import { limitsOf, rangeBetween, type TimeRange } from '../fight/time-range';

/** In milliseconds. How much of the fight a death shows before and after it. */
const BEFORE_DEATH = 10_000;
const AFTER_DEATH = 3000;

/** The part of the fight that the timeline shows, in milliseconds after the pull. */
export interface TimeWindow {
  start: number;
  end: number;
}

export function openWindow(range: TimeRange, duration: number): TimeWindow {
  return limitsOf(range, duration);
}

/** Where a time is in the window, in percent from the left. It is below 0 or above 100 outside of it. */
export function placeIn({ start, end }: TimeWindow, time: number): number {
  return (100 * (time - start)) / (end - start);
}

/** The time at a place in the window, which is from 0 on the left to 1 on the right. */
export function timeAt({ start, end }: TimeWindow, part: number): number {
  return start + Math.min(Math.max(part, 0), 1) * (end - start);
}

export function isInWindow({ start, end }: TimeWindow, time: number): boolean {
  return start <= time && time <= end;
}

/** What an SVG shows of a path of `draw-tracks.ts`. */
export function viewBoxOf({ start, end }: TimeWindow): string {
  return `${start.toString()} 0 ${(end - start).toString()} 100`;
}

/** Shows more of the fight with a factor above 1, or less with one below 1. All of these are in seconds. */
export function scaleRange(
  { from, to }: TimeRange,
  factor: number,
  middle: number,
  last: number,
): TimeRange {
  const length = Math.min(last, Math.max(1, Math.round((to - from) * factor)));
  return moveTo(Math.round(middle - length / 2), length, last);
}

/** Moves a range by this part of its length, and not beyond the fight. */
export function shiftRange({ from, to }: TimeRange, part: number, last: number): TimeRange {
  const length = to - from;
  const step = Math.sign(part) * Math.max(1, Math.round(Math.abs(part) * length));
  return moveTo(from + step, length, last);
}

/** Brings a time into the middle of a range, as far as the fight allows that. The time is in milliseconds. */
export function centerRange({ from, to }: TimeRange, time: number, last: number): TimeRange {
  const length = to - from;
  return moveTo(Math.round(time / 1000 - length / 2), length, last);
}

/** The seconds around a death, but not beyond the fight. Both times are in milliseconds. */
export function rangeAroundDeath(time: number, duration: number): TimeRange {
  const start = Math.max(0, time - BEFORE_DEATH);
  return rangeBetween(start / 1000, (time + AFTER_DEATH) / 1000, duration);
}

function moveTo(start: number, length: number, last: number): TimeRange {
  const from = Math.min(Math.max(0, start), last - length);
  return { from, to: from + length };
}
