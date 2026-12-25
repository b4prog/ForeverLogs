import { lastSecond } from './time-range';

/** With more values, a chart would only show each single hit. */
const MAX_VALUES = 80;

/** In seconds. These distances between two times are easy to read. */
const TIME_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300];

/**
 * Cuts a fight into pieces of the same length, and gives how much there was per second in each. The
 * duration and the times are in milliseconds.
 */
export function countPerSecond(
  hits: readonly { time: number; amount: number }[],
  duration: number,
): number[] {
  const seconds = duration / 1000;
  const values = Array.from({ length: Math.min(MAX_VALUES, Math.ceil(seconds)) }, () => 0);
  for (const { time, amount } of hits) {
    const piece = findPiece(time, duration, values.length);
    values[piece] = (values[piece] ?? 0) + (amount * values.length) / seconds;
  }
  return values;
}

/** Where a second is in a chart of the whole fight, in percent. The last whole one stands for the end. */
export function toPercent(second: number, duration: number): number {
  return second === lastSecond(duration) ? 100 : (100_000 * second) / duration;
}

/** The second at which a pointer is in a chart of the whole fight. */
export function findSecond({ clientX }: PointerEvent, chart: Element, duration: number): number {
  const { left, width } = chart.getBoundingClientRect();
  const part = Math.min(Math.max((clientX - left) / width, 0), 1);
  return (part * duration) / 1000;
}

/** Tells which of the pieces of a fight has a time. The last one also has the very end. */
export function findPiece(time: number, duration: number, pieces: number): number {
  return Math.min(Math.floor((time * pieces) / duration), pieces - 1);
}

/** Round values from 0 to the highest one or just above it, such as 0, 2000, 4000 and 6000. */
export function findTicks(values: readonly number[]): number[] {
  const highest = Math.max(4, ...values);
  const magnitude = 10 ** Math.floor(Math.log10(highest / 4));
  const factor = [1, 2, 5].find((candidate) => candidate * magnitude * 4 >= highest) ?? 10;
  return countUp(factor * magnitude, Math.ceil(highest / (factor * magnitude)));
}

/** Round times from 0 to the last second or just before it, such as 0, 30, 60 and 90. */
export function findTimes(lastSecond: number): number[] {
  const step = TIME_STEPS.find((candidate) => lastSecond / candidate <= 6) ?? 600;
  return countUp(step, Math.floor(lastSecond / step));
}

function countUp(step: number, steps: number): number[] {
  return Array.from({ length: steps + 1 }, (_, index) => index * step);
}
