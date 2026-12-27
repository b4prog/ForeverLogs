// Lists the spells that the enemies use at a boss, to find its mechanics in the logs of a folder. It never
// prints the name of a player. Run it with `make boss-spells BOSS=3341`.
import console from 'node:console';
import process from 'node:process';
import { findFights } from './find-fights.mjs';
import './run-typescript.mjs';

const { findAuras } = await import('../src/app/combat-log/find-auras');
const { findCasts } = await import('../src/app/combat-log/find-casts');
const { findTracks } = await import('../src/app/combat-log/find-tracks');
const { timeInFight } = await import('../src/app/combat-log/hit');
const { isControlledByPlayer, isFriendly, isPlayer } = await import('../src/app/combat-log/unit');
const { KNOWN_BOSSES } = await import('../src/app/mechanics/known-bosses');
const { findTargets, measureFit } = await import('../src/app/mechanics/testing/measure-area');

/** With fewer hits or fewer other players, nothing tells how large an area is. */
const MIN_PLAYERS = 10;

/** With how many hits and with how many other players it compares each area. More would take too long. */
const MAX_PLAYERS = 1000;

/** An area is no good guess if less of the hits are inside, or less of the other players outside. */
const MIN_PART = 0.8;

/** How much larger both parts together have to be for a cone. A circle always fits nearly as well. */
const MIN_GAIN = 0.05;

/** In milliseconds. A spell hits everybody whom it hits at once within this time. */
const MAX_SPREAD = 300;

const CIRCLES = countUp(1, 120).map((step) => ({ kind: 'circle', radius: step / 2 }));
const CONES = countUp(1, 60).flatMap((reach) =>
  countUp(1, 35).map((step) => ({ kind: 'cone', reach, angle: step * 5 })),
);

/** What the list has about a spell. */
const COLUMNS = [
  ['first', ({ first }) => describeTime(first)],
  ['ID', ({ id }) => id.toString()],
  ['casts', ({ casts }) => describeCount(casts)],
  ['on players', ({ onPlayers }) => describeCount(onPlayers)],
  ['on enemies', ({ onEnemies }) => describeCount(onEnemies)],
  ['hits', ({ hits }) => describeCount(hits)],
  ['at once', ({ atOnce }) => describeCount(atOnce)],
  ['circle', ({ circle }) => describeArea(circle)],
  ['cone', ({ cone }) => describeArea(cone)],
  ['spell', ({ name }) => name],
  ['mechanic', ({ id }) => findMechanic(id)],
];

const [folder = '.', boss = ''] = process.argv.slice(2);
/** What the logs have about each spell, by its ID. */
const spells = new Map();
/** How many tries the logs have at each boss. */
const tries = new Map();
for await (const fight of findFights(folder)) {
  const encounter = `${fight.encounterId} ${fight.name}`;
  tries.set(encounter, (tries.get(encounter) ?? 0) + 1);
  if (fight.encounterId.toString() === boss) {
    addFight(fight);
  }
}
if (spells.size > 0) {
  printList();
} else {
  const question = 'Tell which boss by its number, such as BOSS=3341. The logs have:';
  console.error(
    tries.size > 0 ? question : `There is no try against a boss in the logs of ${folder}`,
  );
  [...tries].forEach((encounter) => console.error(`  ${describeTries(encounter)}`));
  process.exitCode = 1;
}

function addFight(fight) {
  const casts = findCasts(fight);
  const ofRaid = new Set(casts.filter(({ isByEnemy }) => !isByEnemy).map(({ spell }) => spell.id));
  const isOfEnemy = ({ spell, source }) => !ofRaid.has(spell.id) && !(source && isHelper(source));
  for (const { spell, from } of casts.filter(({ isByEnemy }) => isByEnemy)) {
    findRow(spell, from).casts += 1;
  }
  addHits(fight, findHits(fight).filter(isOfEnemy));
  const auras = findAuras(fight).filter(isOfEnemy);
  addAuras(auras.filter(isFromEnemy));
  // The log can blame players for a debuff that a boss gives to one of them. They also give each other some.
  addAuras(auras.filter((aura) => !isFromEnemy(aura) && spells.has(aura.spell.id)));
}

/** Whether this is a pet, a totem or a friend of the raid. */
function isHelper(unit) {
  return !isPlayer(unit.guid) && (isControlledByPlayer(unit) || isFriendly(unit));
}

function isFromEnemy({ type, source }) {
  return source ? !isPlayer(source.guid) : type === 'DEBUFF';
}

/** Leaves out what the players did to their enemies, and what they already had at the pull. */
function addAuras(auras) {
  for (const { spell, from, target, isOnEnemy, player } of auras) {
    if (isOnEnemy && !player) {
      findRow(spell, from).onEnemies += 1;
    } else if (isPlayer(target.guid) && from > 0) {
      findRow(spell, from).onPlayers += 1;
    }
  }
}

/** Finds the same hits as the site, which leaves out what comes after the end. */
function findHits(fight) {
  return fight.events
    .filter(({ kind }) => kind === 'damage' || kind === 'miss')
    .filter(({ time, spell, target }) => time <= fight.endTime && spell && isPlayer(target.guid))
    .map((event) => ({ ...event, time: timeInFight(event, fight), player: event.target.guid }));
}

/** Compares where the players were with where the unit was that hit some of them. */
function addHits(fight, all) {
  const tracks = findTracks(fight);
  const keyOf = ({ spell, source }) => `${spell.id} ${source?.guid}`;
  for (const key of new Set(all.map(keyOf))) {
    const hits = all.filter((hit) => keyOf(hit) === key);
    const [{ spell, source: unit, time }] = hits;
    const row = findRow(spell, time);
    row.hits += hits.length;
    row.atOnce = Math.max(row.atOnce, countAtOnce(hits));
    const place = findStanding(fight, tracks, unit);
    row.targets.push(...findTargets(tracks, { mechanic: {}, unit, place, hits }, CIRCLES[0]));
  }
}

/** Finds where something on the ground was first. The site does not follow it, because nobody can hurt it. */
function findStanding({ events }, tracks, unit) {
  return tracks.some(({ guid }) => guid === unit?.guid)
    ? undefined
    : events.find(({ state }) => state && state.guid === unit?.guid)?.state;
}

function countAtOnce(hits) {
  const players = hits.map(({ time }) =>
    hits
      .filter((hit) => hit.time >= time && hit.time - time <= MAX_SPREAD)
      .map(({ player }) => player),
  );
  return Math.max(...players.map((some) => new Set(some).size));
}

/** Gives what the list has about a spell so far, which now also came at this time. */
function findRow({ id, name }, time) {
  const counts = { casts: 0, onPlayers: 0, onEnemies: 0, hits: 0, atOnce: 0, targets: [] };
  const row = spells.get(id) ?? { id, name, first: Infinity, ...counts };
  row.first = Math.min(row.first, time);
  spells.set(id, row);
  return row;
}

function printList() {
  const rows = [...spells.values()]
    .sort((one, other) => one.first - other.first)
    .map((row) => ({ ...row, ...findAreas(row) }));
  const cells = [
    COLUMNS.map(([title]) => title),
    ...rows.map((row) => COLUMNS.map(([, describe]) => describe(row))),
  ];
  const widths = COLUMNS.map((_, column) => Math.max(...cells.map((line) => line[column].length)));
  console.log(describeTries([...tries].find(([name]) => name.startsWith(`${boss} `))));
  for (const line of cells) {
    console.log(
      line
        .map((cell, column) => alignCell(cell, column, widths[column]))
        .join('  ')
        .trimEnd(),
    );
  }
  console.log(`
first:       when it came first in any try
on players:  how often a player got it as an aura, and the same for enemies
at once:     how many players it hit at most
circle:      the best guess around who did it, in yards, with how much of the hits is inside and how much of
             the other players outside. A cone also has how far it goes to each side.
mechanic:    what it belongs to in src/app/mechanics`);
}

/** Numbers go to the right, and names to the left. */
function alignCell(cell, column, width) {
  return column < COLUMNS.length - 2 ? cell.padStart(width) : cell.padEnd(width);
}

function describeTries([encounter, number]) {
  return `${encounter}, ${number === 1 ? '1 try' : `${number} tries`}`;
}

function describeTime(time) {
  const seconds = Math.floor(time / 1000);
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}`;
}

function describeCount(number) {
  return number > 0 ? number.toString() : '';
}

/** Finds the circle that tells best whom a spell hit, and a cone if that one is clearly better. */
function findAreas({ atOnce, targets }) {
  const groups = [true, false].map((isHit) => targets.filter((target) => target.isHit === isHit));
  if (atOnce < 2 || groups.some((group) => group.length < MIN_PLAYERS)) {
    return {};
  }
  const some = groups.flatMap((group) => {
    const step = Math.ceil(group.length / MAX_PLAYERS);
    return group.filter((_, index) => index % step === 0);
  });
  const [circle, cone] = [CIRCLES, CONES].map((areas) => findBest(areas, some));
  const isBetter = addUp(cone) - addUp(circle) >= MIN_GAIN;
  return { circle: isGood(circle) && circle, cone: isGood(cone) && isBetter && cone };
}

function findBest(areas, targets) {
  return areas
    .map((area) => ({ area, ...measureFit(area, targets) }))
    .reduce((best, fit) => (addUp(fit) > addUp(best) ? fit : best));
}

function addUp({ inside, outside }) {
  return inside + outside;
}

function isGood({ inside, outside }) {
  return Math.min(inside, outside) >= MIN_PART;
}

function describeArea(found) {
  if (!found) {
    return '';
  }
  const { area, inside, outside } = found;
  const size = area.kind === 'cone' ? `${area.reach}, ${area.angle}°` : area.radius.toString();
  return `${size} (${[inside, outside].map((part) => `${Math.floor(100 * part)}%`).join(' ')})`;
}

function findMechanic(id) {
  const mechanics = KNOWN_BOSSES.get(Number(boss))?.mechanics ?? [];
  const known = mechanics.find(({ signal, hits }) =>
    [...(signal?.spells ?? []), ...(hits ?? [])].includes(id),
  );
  return known?.name ?? '';
}

function countUp(first, last) {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}
