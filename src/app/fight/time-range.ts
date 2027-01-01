/** A part of a fight, in whole seconds after the pull. */
export interface TimeRange {
  from: number;
  /** The last second stands for the end of the fight, which comes a little later. */
  to: number;
}

/**
 * The duration of a fight, in milliseconds. It is at least a second here, so that each part of a fight
 * takes some time.
 */
export function measureFight({ startTime, endTime }: { startTime: number; endTime: number }) {
  return Math.max(1000, endTime - startTime);
}

/** The last whole second of a fight. */
export function lastSecond(duration: number): number {
  return Math.floor(duration / 1000);
}

export function wholeFight(duration: number): TimeRange {
  return { from: 0, to: lastSecond(duration) };
}

export function isWholeFight(range: TimeRange, duration: number): boolean {
  return isSameRange(range, wholeFight(duration));
}

export function isSameRange(range: TimeRange, other: TimeRange): boolean {
  return range.from === other.from && range.to === other.to;
}

/** The start and the end of a range, in milliseconds after the pull. */
export function limitsOf({ from, to }: TimeRange, duration: number) {
  return { start: from * 1000, end: to === lastSecond(duration) ? duration : to * 1000 };
}

/** How long a range takes, in seconds. */
export function countSeconds(range: TimeRange, duration: number): number {
  const { start, end } = limitsOf(range, duration);
  return (end - start) / 1000;
}

/** Whether a range has a time, which is in milliseconds after the pull. */
export function isInRange(time: number, range: TimeRange, duration: number): boolean {
  const { start, end } = limitsOf(range, duration);
  // The killing blow is at the very end of the fight.
  return start <= time && (time < end || end === duration);
}

/** The range from one time to another, which are in seconds and in any order. */
export function rangeBetween(time: number, otherTime: number, duration: number): TimeRange {
  const last = lastSecond(duration);
  const from = Math.min(Math.floor(Math.min(time, otherTime)), last - 1);
  const to = Math.min(Math.ceil(Math.max(time, otherTime)), last);
  return { from, to: Math.max(to, from + 1) };
}

/** Reads the range that the address of a page has. Gives the whole fight if there is no valid one. */
export function readRange(from: string | null, to: string | null, duration: number): TimeRange {
  const whole = wholeFight(duration);
  const range = { from: Number(from ?? whole.from), to: Number(to ?? whole.to) };
  const isValid = 0 <= range.from && range.from < range.to && range.to <= whole.to;
  return isValid && Object.values(range).every(Number.isInteger) ? range : whole;
}

/** What the address of a page has for a range. It leaves out the start and the end of the fight. */
export function writeRange({ from, to }: TimeRange, duration: number) {
  return { from: from || null, to: to === lastSecond(duration) ? null : to };
}

/** Such as `1:05`. */
export function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60).toString();
  const rest = Math.floor(seconds % 60).toString();
  return `${minutes}:${rest.padStart(2, '0')}`;
}

/** Such as `1:05.250`, for a time in milliseconds. */
export function formatExactTime(time: number): string {
  const minutes = Math.floor(time / 60_000).toString();
  const rest = ((time % 60_000) / 1000).toFixed(3);
  return `${minutes}:${rest.padStart(6, '0')}`;
}
