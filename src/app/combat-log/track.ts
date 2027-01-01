import { countUntil } from '../shared/count-until';
import type { UnitState } from './log-event';

/** What a unit pays its spells with. */
export type ResourceKind = 'mana' | 'rage' | 'focus' | 'energy';

/**
 * The resources that a unit has all the time, by the type in the log. The others are combo points, and the
 * health that Life Tap costs.
 */
export const RESOURCES: ReadonlyMap<number, ResourceKind> = new Map([
  [0, 'mana'],
  [1, 'rage'],
  [2, 'focus'],
  [3, 'energy'],
]);

export interface Resource {
  kind: ResourceKind;
  /** How much of it was left, from 0 to 1. */
  part: number;
}

/** What the log tells about a unit at one time. */
export interface Sample extends Pick<UnitState, 'x' | 'y' | 'facing' | 'health' | 'maxHealth'> {
  /** In milliseconds after the pull. */
  time: number;
  /** Missing if the unit has none, and until the log tells it. */
  resource?: Resource;
}

/** A time in which a unit was there and alive. Its times are as in `Sample`. */
export interface Life {
  start: number;
  /** When the unit died or disappeared, or the end of the fight if it was still there. */
  end: number;
  hasDied: boolean;
  /**
   * In the order of time. If several events come at once, only the last one counts. The first sample is at
   * the start, with the health from before the first event. Until that event, a unit has the place of it. Only
   * a player who ran ahead comes from where the raid was at the pull.
   *
   * There are none if the log never tells where a player was.
   */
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
  /** As the last event had it. Missing for a dead unit, and as in `Sample`. */
  resource?: Resource;
  /** Whether the log has nothing about the unit for a while around this time, so that the place can be wrong. */
  isGuess: boolean;
}

/**
 * In milliseconds. The log rarely has nothing new about a living player for longer. In the middle of such a
 * gap, one player in ten is more than 5 yards away from the straight line between both places.
 *
 * A longer gap is a guess from its start on, and not only after this time: nearly as many players are that
 * far away from the line after a single second.
 */
const MAX_GAP = 5000;

/** The time between two samples, or after the last one. */
interface Gap {
  before: Sample;
  /** The same as `before` after the last sample. */
  after: Sample;
  /** When the next sample comes, or when the life ends. */
  end: number;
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
  const { before, after, end } = gap;
  const length = end - before.time;
  const part = (time - before.time) / Math.max(1, length);
  const isDead = isOver(life, time);
  return {
    x: before.x + part * (after.x - before.x),
    y: before.y + part * (after.y - before.y),
    facing: before.facing + part * findTurn(before.facing, after.facing),
    health: isDead ? 0 : measureHealth(before),
    resource: isDead ? undefined : before.resource,
    isGuess: !isDead && length > MAX_GAP,
  };
}

/** Tells whether a unit is dead at a time, as in `findMoment`. The log can tell this without a place. */
export function isDeadAt({ lives }: Track, time: number): boolean {
  const life = findLife(lives, time);
  return life !== undefined && isOver(life, time);
}

function isOver({ end, hasDied }: Life, time: number): boolean {
  return hasDied && time >= end;
}

/** Gives the last life for a unit that is dead. Gives nothing if it disappeared, or did not come yet. */
function findLife(lives: readonly Life[], time: number): Life | undefined {
  const life = lives.filter(({ start }) => start <= time).at(-1);
  const isGone = life && !life.hasDied && time > life.end;
  return isGone ? undefined : life;
}

/** Gives nothing if the log does not tell where the unit was. */
function findGap({ end, samples }: Life, time: number): Gap | undefined {
  const next = countUntil(samples, time, (sample) => sample.time);
  const [before, after] = [samples[next - 1], samples[next]];
  return before && { before, after: after ?? before, end: after?.time ?? end };
}

/** The shorter way from one direction to another, in radians. */
export function findTurn(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** The health can be above the maximum for a moment: see `UnitState`. */
function measureHealth({ health, maxHealth }: Sample): number {
  return Math.min(1, health / Math.max(1, maxHealth));
}
