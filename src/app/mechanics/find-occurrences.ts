import type { Fight } from '../combat-log/fight';
import { type AuraSpan, findAuras, type Step } from '../combat-log/find-auras';
import { type Cast, findCasts, type Interrupt } from '../combat-log/find-casts';
import { timeInFight } from '../combat-log/hit';
import type { Place, Spell, Unit } from '../combat-log/log-event';
import { isPlayer } from '../combat-log/unit';
import { assertNever } from '../shared/assert-never';
import type { KnownBoss, Mechanic, Signal } from './mechanic';

/** In milliseconds. How long after its end, or after its last hit, a mechanic can still hit somebody. */
const MAX_DELAY = 5000;

/**
 * A mechanic hit a player. This also counts if a shield absorbed all of it or if the player resisted it,
 * because the player was still in its way.
 */
export interface MechanicHit {
  /** In milliseconds after the pull. */
  time: number;
  /** The GUID of the player. */
  player: string;
  /** Who did it. Missing if the log does not tell. */
  source?: Unit;
  spell: Spell;
}

/**
 * One time that a mechanic happened. All of its times are in milliseconds after the pull.
 *
 * The log can miss the signal of a mechanic, such as the cast of a boss in the fog. Then this only has what the
 * hits tell, as for a mechanic without a signal.
 */
export interface Occurrence {
  mechanic: Mechanic;
  /** The spell of the signal, or of the first hit without one. It has the name from the log. */
  spell: Spell;
  /** When the aura or the cast started, or when the first hit came. */
  from: number;
  /** When it can hurt. This is only later than `from` for a cast, which has to be finished first. */
  activeFrom: number;
  /** When it ended, or when the last hit came without a signal. */
  to: number;
  /** Who carries it, casts it or stands there. Missing if the log does not tell. */
  unit?: Unit;
  /** Who gave the aura. */
  source?: Unit;
  /** Where it stays. Missing if it moves with `unit`, and if the log does not tell. */
  place?: Place;
  /** How many stacks the aura had, as in `AuraSpan`. There are none if this is no aura. */
  stacks: readonly Step[];
  /** In the order of time. */
  hits: readonly MechanicHit[];
  /** Whether this is a cast that was not finished. It hurts nobody, and has no place. */
  isStopped: boolean;
  /** Who stopped the cast or the channel. */
  interrupt?: Interrupt;
}

/** An occurrence that still gets its hits. */
interface Found extends Omit<Occurrence, 'mechanic'> {
  hits: MechanicHit[];
}

/** What the log has in a fight. */
interface Findings {
  duration: number;
  auras: readonly AuraSpan[];
  casts: readonly Cast[];
  /** All the hits of a spell on a player. */
  hits: readonly MechanicHit[];
  /** Where each unit was first, by its GUID. */
  places: ReadonlyMap<string, Place>;
}

/** Finds each time that a mechanic of the boss happened in a fight, in the order of time. */
export function findOccurrences(fight: Fight, { mechanics }: KnownBoss): Occurrence[] {
  const findings = {
    duration: fight.endTime - fight.startTime,
    auras: findAuras(fight),
    casts: findCasts(fight),
    hits: findHits(fight),
    places: findFirstPlaces(fight),
  };
  return mechanics
    .flatMap((mechanic) => findTimes(mechanic, findings))
    .sort((occurrence, other) => occurrence.from - other.from);
}

/** Leaves out what comes after the end, as `findDamageTaken` does. */
function findHits(fight: Fight): MechanicHit[] {
  return fight.events.flatMap((event) => {
    const isHit = event.kind === 'damage' || event.kind === 'miss';
    if (!isHit || !event.spell || !isPlayer(event.target.guid) || event.time > fight.endTime) {
      return [];
    }
    const { source, target, spell } = event;
    return { time: timeInFight(event, fight), player: target.guid, source, spell };
  });
}

function findFirstPlaces({ events }: Fight): ReadonlyMap<string, Place> {
  const places = new Map<string, Place>();
  for (const event of events) {
    if ('state' in event && !places.has(event.state.guid)) {
      const { guid, x, y, facing } = event.state;
      places.set(guid, { x, y, facing });
    }
  }
  return places;
}

function findTimes(mechanic: Mechanic, findings: Findings): Occurrence[] {
  const { signal, hits: spells = [] } = mechanic;
  const found = signal ? findBySignal(signal, findings) : [];
  found.sort((one, other) => one.activeFrom - other.activeFrom);
  /** No signal tells what these belong to. */
  const rest: MechanicHit[] = [];
  for (const hit of findings.hits.filter(({ spell }) => spells.includes(spell.id))) {
    (findCause(found, hit)?.hits ?? rest).push(hit);
  }
  return [...found, ...findByHits(rest)].map((one) => ({ mechanic, ...one }));
}

function findBySignal(signal: Signal, { duration, auras, casts, places }: Findings): Found[] {
  const isSignal = ({ spell }: AuraSpan | Cast) => signal.spells.includes(spell.id);
  switch (signal.kind) {
    case 'aura':
      return auras
        .filter(isSignal)
        .filter(({ isOnEnemy, target }) =>
          signal.on === 'enemy' ? isOnEnemy : isPlayer(target.guid),
        )
        .map(readAura);
    case 'ground':
      return auras
        .filter(isSignal)
        .filter(({ isOnEnemy }) => isOnEnemy)
        .map((aura) => ({ ...readAura(aura), place: places.get(aura.target.guid) }));
    case 'cast':
      return casts
        .filter(isSignal)
        .filter(({ isByEnemy }) => isByEnemy)
        .map((cast) => readCast(cast, duration, signal.lasts));
    default:
      return assertNever(signal);
  }
}

function readAura({ spell, from, to, target: unit, source, stacks }: AuraSpan): Found {
  return { spell, from, activeFrom: from, to, unit, source, stacks, hits: [], isStopped: false };
}

/** An interrupt ends a cast, and also a channel that was already finished. */
function readCast(cast: Cast, duration: number, lasts = 0): Found {
  const { spell, from, time: activeFrom, source: unit, place, isFinished, interrupt } = cast;
  const end = isFinished ? Math.min(activeFrom + lasts, duration) : from;
  const to = interrupt?.time ?? end;
  const isStopped = !isFinished;
  return { spell, from, activeFrom, to, unit, place, stacks: [], hits: [], isStopped, interrupt };
}

/**
 * Finds what a hit belongs to. Several can go on at once, and the log often tells which one it was: that of the
 * unit that it blames, or that of the player who got hit. If not, this is the last one that began to hurt, which
 * a cast does at its end. There is none if all of them are over for too long.
 */
function findCause(
  found: readonly Found[],
  { time, player, source }: MechanicHit,
): Found | undefined {
  const possible = found.filter(({ activeFrom, to, hits, isStopped }) => {
    const lastTime = Math.max(to, hits.at(-1)?.time ?? 0);
    return !isStopped && activeFrom <= time && time - lastTime <= MAX_DELAY;
  });
  const findLastOf = (guid: string) => possible.filter(({ unit }) => unit?.guid === guid).at(-1);
  return (source && findLastOf(source.guid)) ?? findLastOf(player) ?? possible.at(-1);
}

/** Finds the times that only the hits tell. */
function findByHits(all: readonly MechanicHit[]): Found[] {
  const found: Found[] = [];
  for (const hit of all) {
    const { time, spell } = hit;
    const last = found.at(-1);
    if (last && time - last.to <= MAX_DELAY) {
      last.to = time;
      last.hits.push(hit);
    } else {
      const times = { from: time, activeFrom: time, to: time };
      found.push({ spell, ...times, stacks: [], hits: [hit], isStopped: false });
    }
  }
  return found;
}
