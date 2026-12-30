import type { AuraSpan } from '../combat-log/find-auras';
import type { Cast } from '../combat-log/find-casts';
import type { Death } from '../combat-log/find-deaths';
import type { Place, Spell } from '../combat-log/log-event';
import { findMoment, type Track } from '../combat-log/track';
import { isPlayer } from '../combat-log/unit';
import { assertNever } from '../shared/assert-never';
import type { PoolSignal } from './mechanic';

/**
 * In yards. How far from the middle of a pool the log can have the player who uses it up. That is more than the size
 * of the pool, because the log is a bit late with the place of somebody who runs.
 */
const MAX_REACH = 10;

/** In milliseconds. The log has the end of a debuff that a death takes away up to this long before the death. */
const MAX_BEFORE_DEATH = 500;

/** What the log has in a fight that leaves pools or uses them up. */
export interface Traces {
  /** Of the fight, in milliseconds. */
  duration: number;
  auras: readonly AuraSpan[];
  casts: readonly Cast[];
  /** Those of the players. */
  deaths: readonly Death[];
  tracks: readonly Track[];
}

/** What a mechanic left on the ground. Its times are in milliseconds after the pull. */
export interface Pool {
  /** That of what left it. */
  spell: Spell;
  from: number;
  /** When it starts to do something. */
  activeFrom: number;
  /** When somebody used it up, or the end of the fight. */
  to: number;
  /** Missing if the log does not tell where it is. */
  place?: Place;
  /** The GUID of the player who used it up. */
  usedBy?: string;
}

/** Finds everything that a mechanic left on the ground. */
export function findPools(signal: PoolSignal, traces: Traces): Pool[] {
  const { delay = 0, clears } = signal;
  const pools: Pool[] = findRemains(signal, traces).map(({ spell, time, place }) => {
    return { spell, from: time, activeFrom: time + delay, to: traces.duration, place };
  });
  for (const { player, time } of findFreed(clears, traces)) {
    const place = findPlaceAt(traces.tracks, player, time);
    const usable = pools
      .filter(({ usedBy, activeFrom }) => usedBy === undefined && activeFrom <= time)
      .filter((pool) => measureDistance(pool.place, place) <= MAX_REACH);
    const pool = findNearest(usable, place);
    if (pool) {
      pool.usedBy = player;
      pool.to = time;
    }
  }
  return pools;
}

/** Tells where a player was at a time, in milliseconds after the pull. Gives nothing if the log does not tell. */
export function findPlaceAt(
  tracks: readonly Track[],
  player: string,
  time: number,
): Place | undefined {
  const track = tracks.find(({ guid }) => guid === player);
  const moment = track && findMoment(track, time);
  return moment && { x: moment.x, y: moment.y, facing: moment.facing };
}

/** Finds the one that is the closest to a place. If the log does not tell the places, this is the last one. */
export function findNearest<Item extends { place?: Place }>(
  items: readonly Item[],
  place: Place | undefined,
): Item | undefined {
  const distances = items.map((item) => measureDistance(item.place, place));
  return items[distances.lastIndexOf(Math.min(...distances))];
}

/** Finds what left something, when and where. What still goes on at the end of the fight has left nothing. */
function findRemains({ leftBy, spells }: PoolSignal, { duration, auras, casts, tracks }: Traces) {
  switch (leftBy) {
    case 'aura':
      return auras
        .filter(({ spell, target }) => spells.includes(spell.id) && isPlayer(target.guid))
        .filter(({ to }) => to < duration)
        .map(({ spell, target, to }) => {
          return { spell, time: to, place: findPlaceAt(tracks, target.guid, to) };
        });
    case 'cast':
      return casts
        .filter(({ spell, isByEnemy }) => spells.includes(spell.id) && isByEnemy)
        .filter(({ isFinished }) => isFinished);
    default:
      return assertNever(leftBy);
  }
}

/** Finds who lost a debuff without dying, and when. The end of the fight frees nobody. */
function findFreed(debuff: number | undefined, { duration, auras, deaths }: Traces) {
  return auras
    .filter(({ spell, target }) => spell.id === debuff && isPlayer(target.guid))
    .map(({ target, to }) => ({ player: target.guid, time: to }))
    .filter(({ time }) => time < duration)
    .filter(({ player, time }) => !deaths.some((death) => isTakenBy(death, player, time)))
    .sort((one, other) => one.time - other.time);
}

/** Whether a death took a debuff away that ended at this time. */
function isTakenBy(death: Death, player: string, time: number): boolean {
  return death.player === player && time <= death.time && death.time - time <= MAX_BEFORE_DEATH;
}

/** In yards. Infinite if one of the places is missing. */
function measureDistance(one: Place | undefined, other: Place | undefined): number {
  return one && other ? Math.hypot(one.x - other.x, one.y - other.y) : Infinity;
}
