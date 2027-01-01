// Reads the combat logs of a folder with the code of the site, and lists the tries that it finds, with
// the damage, the healing and the deaths of the raid. Fails if it cannot read a line, if a fight misses
// something or changes when the site stores it, if the replay of a fight shows something else than the
// log, if a raid was not on the floor of its room, if a mechanic of a boss has another name or size, if a spell
// of a specialization or of the catalog of defenses has another name, if the survivability of a player has other
// numbers than the tables, or if it is too slow. Run it with `make check-logs`.
import console from 'node:console';
import { openAsBlob } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { findLogs } from './find-fights.mjs';
import { MechanicsCheck } from './mechanics-check.mjs';
import './run-typescript.mjs';
import { SpecsCheck } from './specs-check.mjs';
import { SurvivalCheck } from './survival-check.mjs';

/** If TypeScript cannot keep below this, the reader needs a faster language. */
const MAX_SECONDS_PER_100_MB = 3;

/** In milliseconds. The log can have two events about the same thing this far apart. */
const MAX_DELAY = 10;

/**
 * If less of the positions are on the floor of a room, its drawing is wrong. Some never are, such as those of
 * a player who jumps on an obstacle or leaves the fight.
 */
const MIN_PART_ON_FLOOR = 0.98;

const { FightFinder } = await import('../src/app/combat-log/fight-finder');
const { findAuras } = await import('../src/app/combat-log/find-auras');
const { findCastMoment } = await import('../src/app/combat-log/cast-track');
const { findCastTracks } = await import('../src/app/combat-log/find-cast-tracks');
const { AUTO_SHOT, findCasts } = await import('../src/app/combat-log/find-casts');
const { findDamageDone, findDamageTaken, isDamageTaken, readDamage } =
  await import('../src/app/combat-log/find-damage');
const { findDeaths, isSpirit } = await import('../src/app/combat-log/find-deaths');
const { findHealing } = await import('../src/app/combat-log/find-healing');
const { findPositions } = await import('../src/app/combat-log/find-positions');
const { findTracks } = await import('../src/app/combat-log/find-tracks');
const { timeInFight } = await import('../src/app/combat-log/hit');
const { LogReader } = await import('../src/app/combat-log/log-reader');
const { packFight, unpackFight } = await import('../src/app/combat-log/pack-fight');
const { readLines } = await import('../src/app/combat-log/read-lines');
const { findMoment, isDeadAt } = await import('../src/app/combat-log/track');
const { isControlledByPlayer, isCreature, isPet, isPlayer } =
  await import('../src/app/combat-log/unit');
const { findSlowSpells } = await import('../src/app/mechanics/find-slow-spells');
const { KNOWN_BOSSES } = await import('../src/app/mechanics/known-bosses');
const { KNOWN_ROOMS } = await import('../src/app/room/known-rooms');
const { findFloor } = await import('../src/app/room/testing/find-floor');

const folder = process.argv[2] ?? '.';
const reader = new LogReader();
/** How many times each problem was found. */
const problems = new Map();
/** How many positions the players had in each room that the site knows, and how many are on its floor. */
const rooms = new Map();
const checks = [new MechanicsCheck(), new SpecsCheck(), new SurvivalCheck()];
let lines = 0;
let megabytes = 0;
let storedMegabytes = 0;
let seconds = 0;
let tries = 0;
let kills = 0;
for await (const log of findLogs(folder)) {
  console.log(log);
  console.log('   pull   time  damage done  damage taken    healing  deaths');
  const file = await openAsBlob(join(folder, log));
  megabytes += file.size / 1_000_000;
  for await (const found of findFights(file)) {
    await report(found);
  }
}

if (lines === 0) {
  console.error(`There is no combat log in ${folder}`);
  process.exit(1);
}
// The limit is not lower for a small log, because the first lines always take longer.
const limit = Math.max(1, megabytes / 100) * MAX_SECONDS_PER_100_MB;
console.log(`${lines} lines, ${megabytes.toFixed()} MB: ${tries} tries, ${kills} kills`);
console.log(`The site stores these tries in ${storedMegabytes.toFixed(1)} MB.`);
console.log(`Read in ${seconds.toFixed(1)} s. The limit is ${limit.toFixed(1)} s.`);
console.log('The part of the positions that is on the floor of each room:');
for (const [name, { all, onFloor }] of rooms) {
  const part = onFloor / all;
  console.log(`  ${(100 * part).toFixed(1).padStart(5)}%  ${name}`);
  if (part < MIN_PART_ON_FLOOR) {
    problems.set(`Positions that are not on the floor of the room of ${name}`, all - onFloor);
  }
}
for (const check of checks) {
  check.describe().forEach((line) => console.log(line));
  for (const [problem, count] of check.findProblems()) {
    problems.set(problem, count);
  }
}
for (const [type, count] of reader.unreadLines) {
  problems.set(`Lines that cannot be read, of type ${type || 'unknown'}`, count);
}
for (const [problem, count] of problems) {
  console.error(`${problem}: ${count}`);
}
process.exitCode = seconds > limit || problems.size > 0 ? 1 : 0;

/** Finds the fights of a log. The clock stops while the caller works with them. */
async function* findFights(file) {
  const finder = new FightFinder();
  let start = performance.now();
  for await (const piece of readLines(file)) {
    lines += piece.length;
    const fights = piece.map((line) => finder.add(line, reader.read(line)));
    seconds += (performance.now() - start) / 1000;
    yield* fights.filter((found) => found !== undefined);
    start = performance.now();
  }
  const last = finder.finish();
  if (last) {
    yield last;
  }
}

async function report(found) {
  const { fight } = found;
  tries += 1;
  kills += fight.result === 'kill' ? 1 : 0;
  console.log(describe(fight));
  findProblems(fight).forEach(count);
  visitRoom(fight);
  checks.forEach((check) => check.add(fight));
  const stored = await packFight(found);
  storedMegabytes += stored.byteLength / 1_000_000;
  if (toText(await unpackFight(stored)) !== toText(fight)) {
    count('Tries that change when the site stores them');
  }
}

/** Counts the positions of a fight, if the site knows its room. */
function visitRoom(fight) {
  const room = KNOWN_ROOMS.get(fight.encounterId);
  const positions = findPositions(fight);
  if (room && positions.length > 0) {
    const { all, onFloor } = rooms.get(fight.name) ?? { all: 0, onFloor: 0 };
    rooms.set(fight.name, {
      all: all + positions.length,
      onFloor: onFloor + positions.filter(findFloor(room)).length,
    });
  }
}

function count(problem) {
  problems.set(problem, (problems.get(problem) ?? 0) + 1);
}

function toText(fight) {
  return JSON.stringify({ ...fight, owners: [...fight.owners] });
}

function describe(fight) {
  const { name, startTime, endTime, result, bosses } = fight;
  const clock = new Date(startTime).toTimeString().slice(0, 5);
  const duration = Math.floor((endTime - startTime) / 1000);
  const minutes = Math.floor(duration / 60).toString();
  const time = `${minutes.padStart(2)}:${(duration % 60).toString().padStart(2, '0')}`;
  const left = bosses.map((boss) => `${boss.name} ${percentage(boss.health, boss.maxHealth)}`);
  const end = result === 'kill' ? '' : ` (${left.join(', ') || 'no boss was hurt'})`;
  const [done, taken, healing] = [findDamageDone, findDamageTaken, findHealing].map((find) =>
    addUp(find(fight)).toLocaleString('en-US'),
  );
  const amounts = `${done.padStart(11)}  ${taken.padStart(12)}  ${healing.padStart(9)}`;
  const deaths = findDeaths(fight).length.toString().padStart(6);
  return `  ${clock}  ${time}  ${amounts}  ${deaths}  ${result}  ${name}${end}`;
}

function addUp(hits, key = 'amount') {
  return hits.reduce((sum, hit) => sum + hit[key], 0);
}

function percentage(part, total) {
  return `${Math.round((100 * part) / total)}%`;
}

function findProblems(fight) {
  const { players, owners, events } = fight;
  const nameless = players.filter(({ name }) => !name);
  const unknownClasses = players.filter(({ playerClass }) => !playerClass);
  const lostHits = events.filter(
    ({ kind, source }) => kind === 'damage' && source && isLost(source, owners),
  );
  return [
    ...nameless.map(() => 'Players without a name'),
    ...unknownClasses.map(() => 'Players of a class that the site does not know'),
    ...lostHits.map(({ source }) => `Hits without a player, from ${source.name}`),
    ...(doShieldsMatch(fight)
      ? []
      : ['Tries whose shields absorbed more or less than the hits say']),
    ...findLostBlows(fight).map(() => 'Deadly hits that are not the killing blow of a death'),
    ...findWrongAuras(fight).map(({ type }) => `Auras that do not match a ${type}`),
    ...findLostCasts(fight).map(() => 'Interrupts of a cast that the site does not know'),
    ...findReplayProblems(fight),
  ];
}

/**
 * Whether shields absorbed as much as the hits on players say. If not, the site misses hits or counts
 * some twice.
 */
function doShieldsMatch(fight) {
  const { events, endTime } = fight;
  const shields = events.filter(
    ({ kind, target, time }) => kind === 'absorb' && isPlayer(target.guid) && time <= endTime,
  );
  // Blessing of Sacrifice also takes away a part of a hit, and is no shield.
  const hasSplitDamage = events.some(({ type }) => type === 'DAMAGE_SPLIT');
  return hasSplitDamage || addUp(shields, 'amount') === addUp(findDamageTaken(fight), 'absorbed');
}

/**
 * Finds the hits that took more than the health that a player had left, and that no death has as its
 * killing blow. If there are any, the site misses deaths or blames the wrong hit.
 */
function findLostBlows(fight) {
  const keys = ['player', 'time', 'amount'];
  const blows = findDeaths(fight).map(({ killingBlow }) => killingBlow);
  // Not from `findDamageTaken`: it leaves out what comes just after the end, when players still die.
  const hits = fight.events
    .filter((event) => isDamageTaken(event) && isPlayer(event.target.guid))
    .map((event) => ({
      player: event.target.guid,
      time: timeInFight(event, fight),
      ...readDamage(event),
    }));
  return hits.filter(
    (hit) => hit.overkill > 0 && !blows.some((blow) => keys.every((key) => blow[key] === hit[key])),
  );
}

/**
 * Finds the casts that the site only knows because somebody interrupted them. They start right then, but so
 * can a cast whose start is in the log.
 */
function findLostCasts(fight) {
  const keyOf = (unit, spell, time) => [unit?.guid, spell.id, time].join(' ');
  const starts = new Set(
    fight.events
      .filter(({ kind }) => kind === 'castStart' || kind === 'cast')
      .map((event) => keyOf(event.source, event.spell, timeInFight(event, fight))),
  );
  const slowSpells = findSlowSpells(KNOWN_BOSSES.get(fight.encounterId));
  return findCasts(fight, slowSpells).filter(
    ({ source, spell, from, interrupt }) =>
      from === interrupt?.time && !starts.has(keyOf(source, spell, from)),
  );
}

/**
 * Compares what the replay shows with every place, health and death in the log. It shows a priest as dead who goes on
 * as a spirit.
 */
function findReplayProblems(fight) {
  const tracks = new Map(findTracks(fight).map((track) => [track.guid, track]));
  const wrongStates = listStates(fight).filter((state) => {
    const track = tracks.get(state.guid);
    const isHidden = track && isDeadAt(track, state.time) && isSpirit(state, fight);
    return track && !isHidden && !matches(state, findMoment(track, state.time));
  });
  // The replay leaves out players who are not in the raid.
  const raid = new Set(fight.players.map(({ guid }) => guid));
  const lostDeaths = findDeaths(fight).filter(({ player, time }) => {
    const track = tracks.get(player);
    return raid.has(player) && !(track && isDeadAt(track, time));
  });
  return [
    ...wrongStates.map(() => 'Places or health that the replay shows wrong'),
    ...lostDeaths.map(() => 'Deaths that the replay does not show'),
    ...findBrokenBars(fight).map(() => 'Casts that the replay does not show for the whole time'),
  ];
}

/** Finds the casts whose bar the replay does not show from their start until their end. */
function findBrokenBars(fight) {
  const slowSpells = findSlowSpells(KNOWN_BOSSES.get(fight.encounterId));
  const tracks = findCastTracks(fight, slowSpells);
  const casts = findCasts(fight, slowSpells).filter(
    ({ source, spell, from, time }) => source && spell.id !== AUTO_SHOT && time > from,
  );
  return casts.filter(({ source, spell, from, time }) => {
    const bars = [from, (from + time) / 2, time - 1].map((moment) =>
      findCastMoment(tracks.get(source.guid) ?? [], moment),
    );
    return !bars.every(
      (bar) => bar?.state === 'casting' && bar.spells.some(({ name }) => name === spell.name),
    );
  });
}

/** Gives the last state of each unit at each time, unless it died right then. */
function listStates(fight) {
  const states = new Map();
  for (const event of fight.events) {
    const time = timeInFight(event, fight);
    if (event.state) {
      states.set(`${event.state.guid} ${time}`, { ...event.state, time });
    }
  }
  for (const event of fight.events.filter(({ kind }) => kind === 'death')) {
    states.delete(`${event.target.guid} ${timeInFight(event, fight)}`);
  }
  return [...states.values()];
}

/**
 * Whether the replay shows a unit the way the log has it. It leaves out a creature that was dead from the
 * start. The health can be above the maximum for a moment, but the replay never shows that.
 */
function matches({ guid, x, y, health, maxHealth }, moment) {
  if (!moment) {
    return isCreature(guid) && health === 0;
  }
  const part = Math.min(1, health / Math.max(1, maxHealth));
  return moment.x === x && moment.y === y && moment.health === part;
}

/** Finds the events that tell something else about an aura than what the site shows. */
function findWrongAuras(fight) {
  const auras = findAuras(fight);
  const raid = new Set(fight.players.map(({ guid }) => guid));
  return fight.events.filter(
    (event) =>
      event.time <= fight.endTime &&
      event.target &&
      showsAuras(event.target, raid) &&
      contradicts(event, auras, timeInFight(event, fight)),
  );
}

/** Whether the site shows the auras of a unit. It leaves out totems and enemies that a player controls. */
function showsAuras(unit, raid) {
  const { guid } = unit;
  return raid.has(guid) || isPet(guid) || (isCreature(guid) && !isControlledByPlayer(unit));
}

/**
 * A shield is there when it absorbs damage, and so is an aura that a dispel could not remove. An aura that
 * somebody removes or breaks ends then.
 */
function contradicts(event, auras, time) {
  const hasNone = (spell, isRight) =>
    !auras.some(
      (aura) =>
        aura.spell.id === spell.id && aura.target.guid === event.target.guid && isRight(aura),
    );
  const isThere = ({ from, to }) => from <= time && time <= to;
  switch (event.kind) {
    case 'absorb':
      return hasNone(event.shield, isThere);
    case 'dispelFailed':
      return hasNone(event.aura, isThere);
    case 'dispel':
      return hasNone(event.removedAura, (aura) => shrinksAt(aura, time));
    case 'auraBroken':
      return hasNone(event.spell, (aura) => shrinksAt(aura, time));
    default:
      return false;
  }
}

/** Whether an aura ends at that time or loses some of its stacks. */
function shrinksAt({ to, stacks }, time) {
  const losses = stacks.filter(({ count }, index) => count < (stacks[index - 1]?.count ?? 0));
  return [to, ...losses.map((step) => step.time)].some(
    (change) => Math.abs(change - time) <= MAX_DELAY,
  );
}

/** Whether a player controls the unit and the site does not know which one. */
function isLost(unit, owners) {
  return (
    isControlledByPlayer(unit) && !isPlayer(unit.guid) && !isPlayer(owners.get(unit.guid) ?? '')
  );
}
