import type { Fight } from '../combat-log/fight';
import { type AuraSpan, findAuras, type Step } from '../combat-log/find-auras';
import { type Cast, findCasts, type Interrupt } from '../combat-log/find-casts';
import { type Death, findDeaths } from '../combat-log/find-deaths';
import type { Place, Spell, Unit } from '../combat-log/log-event';
import { isPlayer } from '../combat-log/unit';
import { assertNever } from '../shared/assert-never';
import { findPlayerHits, type PlayerHit } from './find-player-hits';
import type { CastSignal, KnownBoss, Mechanic, MechanicArea, Signal } from './mechanic';

/** In milliseconds. How long after its end, or after its last hit, a mechanic can still hit somebody. */
const MAX_DELAY = 5000;

/** In milliseconds. How long after its end the area of a cast can still hit somebody. */
const MAX_AREA_DELAY = 500;

/** A mechanic hit a player. It always has a spell. */
export interface MechanicHit extends PlayerHit {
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
  /** Where the log has `source` first. A statue is still there, which nobody can hurt and which never moves. */
  sourcePlace?: Place;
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

/**
 * Finds the hits that an area is about. What a cast does to a player later is no longer one of them: it left a
 * debuff, which hurts wherever the player goes.
 */
export function findAreaHits(
  { mechanic, to, hits }: Occurrence,
  { hits: spells }: MechanicArea,
): MechanicHit[] {
  const lastTime = mechanic.signal?.kind === 'cast' ? to + MAX_AREA_DELAY : Infinity;
  return hits.filter(({ time, spell }) => time <= lastTime && (spells?.includes(spell.id) ?? true));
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
  /** Those of the players, in the order of time. */
  deaths: readonly Death[];
  /** All the hits of a spell on a player. */
  hits: readonly MechanicHit[];
  /** Where each unit was first, by its GUID. */
  places: ReadonlyMap<string, Place>;
}

/** Finds each time that a mechanic of the boss happened in a fight, in the order of time. */
export function findOccurrences(fight: Fight, boss: KnownBoss): Occurrence[] {
  const findings = {
    duration: fight.endTime - fight.startTime,
    auras: findAuras(fight),
    casts: findCasts(fight),
    deaths: findDeaths(fight),
    hits: findPlayerHits(fight, boss).filter(isOfSpell),
    places: findFirstPlaces(fight),
  };
  return boss.mechanics
    .flatMap((mechanic) => findTimes(mechanic, findings))
    .sort((occurrence, other) => occurrence.from - other.from);
}

function isOfSpell(hit: PlayerHit): hit is MechanicHit {
  return hit.spell !== undefined;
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
  return [...found, ...findByHits(rest, signal)].map((one) => ({ mechanic, ...one }));
}

function findBySignal(signal: Signal, findings: Findings): Found[] {
  const { auras, casts, places } = findings;
  const isSignal = ({ spell }: AuraSpan | Cast) => signal.spells.includes(spell.id);
  switch (signal.kind) {
    case 'aura':
      return auras
        .filter(isSignal)
        .filter(({ isOnEnemy, target }) =>
          signal.on === 'enemy' ? isOnEnemy : isPlayer(target.guid),
        )
        .map((aura) => ({
          ...readAura(aura),
          sourcePlace: places.get(aura.source?.guid ?? ''),
        }));
    case 'ground':
      return auras
        .filter(isSignal)
        .filter(({ isOnEnemy }) => isOnEnemy)
        .map((aura) => ({ ...readAura(aura), place: places.get(aura.target.guid) }));
    case 'cast':
      return casts
        .filter(isSignal)
        .filter(({ isByEnemy }) => isByEnemy)
        .map((cast) => readCast(cast, signal, findings));
    default:
      return assertNever(signal);
  }
}

function readAura({ spell, from, to, target: unit, source, stacks }: AuraSpan): Found {
  return { spell, from, activeFrom: from, to, unit, source, stacks, hits: [], isStopped: false };
}

/**
 * An interrupt ends a cast, and also a channel that was already finished. The death of a player ends what that player
 * carries, which does not come back if somebody resurrects them.
 */
function readCast(
  cast: Cast,
  { on, lasts = 0 }: CastSignal,
  { duration, deaths }: Findings,
): Found {
  const { spell, from, time: activeFrom, source, target, place, isFinished, interrupt } = cast;
  const unit = on === 'player' ? target : source;
  const death = deaths.find(({ player, time }) => player === unit?.guid && time >= from);
  const end = isFinished ? Math.min(activeFrom + lasts, death?.time ?? duration) : from;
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

/** Finds the times that only the hits tell. If the log misses a cast, they also tell who cast it. */
function findByHits(all: readonly MechanicHit[], signal?: Signal): Found[] {
  const found: Found[] = [];
  for (const hit of all) {
    const { time, spell, source } = hit;
    const unit = signal?.kind === 'cast' && signal.on !== 'player' ? source : undefined;
    const last = found.filter((one) => one.unit?.guid === unit?.guid).at(-1);
    if (last && time - last.to <= MAX_DELAY) {
      last.to = time;
      last.hits.push(hit);
    } else {
      const times = { from: time, activeFrom: time, to: time };
      found.push({ spell, ...times, unit, stacks: [], hits: [hit], isStopped: false });
    }
  }
  return found;
}
