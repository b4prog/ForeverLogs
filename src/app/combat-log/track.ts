import type { UnitState } from './log-event';

/** What the log tells about a unit at one time. */
export interface Sample extends Pick<UnitState, 'x' | 'y' | 'facing' | 'health' | 'maxHealth'> {
  /** In milliseconds after the pull. */
  time: number;
}

/** A time in which a unit was there and alive. Its times are as in `Sample`. */
export interface Life {
  start: number;
  /** When the unit died or disappeared, or the end of the fight if it was still there. */
  end: number;
  hasDied: boolean;
  /** In the order of time. If several events come at once, only the last one counts. */
  samples: Sample[];
}

/** Where a unit was during a fight, and how healthy it was. */
export interface Track {
  guid: string;
  /** Missing for a player whom the log does not name. */
  name?: string;
  /** An `add` is an enemy that is no boss. A `friend` is a creature that the raid has to heal. */
  role: 'player' | 'boss' | 'add' | 'friend';
  /** In the order of time. A player who comes back to life has several. */
  lives: Life[];
}

/** What a unit was like at any time of a fight. */
export interface Moment extends Pick<Sample, 'x' | 'y' | 'facing'> {
  /** The part of its health that was left, from 0 to 1. */
  health: number;
  isDead: boolean;
  /** Whether the log has nothing about the unit for a while around this time, so that the place can be wrong. */
  isGuess: boolean;
}

/**
 * In milliseconds. The log rarely has nothing new about a living player for longer. In the middle of such a
 * gap, one player in ten is more than 5 yards away from the straight line between both places.
 */
const MAX_GAP = 5000;

/** The time between two samples, or until the first one, or after the last one. */
interface Gap {
  from: number;
  to: number;
  /** The same as `after` if the unit only has a sample on one side of the gap. */
  before: Sample;
  after: Sample;
}

/**
 * Tells what a unit was like at a time, in milliseconds after the pull. It moves on a straight line from each
 * place in the log to the next one. A unit that died stays where it was.
 *
 * Gives nothing while the unit is not there, or if the log never tells where a player was.
 */
export function findMoment({ lives }: Track, time: number): Moment | undefined {
  const life = findLife(lives, time);
  const gap = life && findGap(life, time);
  if (!gap) {
    return undefined;
  }
  const { from, to, before, after } = gap;
  const part = (time - from) / Math.max(1, to - from);
  const isDead = life.hasDied && time >= life.end;
  return {
    x: before.x + part * (after.x - before.x),
    y: before.y + part * (after.y - before.y),
    facing: before.facing + part * findTurn(before.facing, after.facing),
    health: isDead ? 0 : measureHealth(before),
    isDead,
    isGuess: !isDead && to - from > MAX_GAP,
  };
}

/** Gives the last life for a unit that is dead. Gives nothing if it disappeared, or did not come yet. */
function findLife(lives: readonly Life[], time: number): Life | undefined {
  const life = lives.filter(({ start }) => start <= time).at(-1);
  const isGone = life && !life.hasDied && time > life.end;
  return isGone ? undefined : life;
}

/** Gives nothing if the log does not tell where the unit was. */
function findGap({ start, end, samples }: Life, time: number): Gap | undefined {
  const next = countUntil(samples, time);
  const [last, following] = [samples[next - 1], samples[next]];
  const before = last ?? following;
  const after = following ?? last;
  return before && after
    ? { from: last?.time ?? start, to: following?.time ?? end, before, after }
    : undefined;
}

/** Counts the samples up to a time. */
function countUntil(samples: readonly Sample[], time: number): number {
  let [low, high] = [0, samples.length];
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((samples[middle]?.time ?? 0) <= time) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

/** The shorter way from one direction to another, in radians. */
function findTurn(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** The health can be above the maximum for a moment: see `UnitState`. */
function measureHealth({ health, maxHealth }: Sample): number {
  return Math.min(1, health / Math.max(1, maxHealth));
}
