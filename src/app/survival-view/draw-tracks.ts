import type { HealthStep } from '../survival-analysis/find-health';
import type { PressureStep } from '../survival-analysis/find-pressure';

/**
 * All paths here have the time in milliseconds from left to right, and 100 from the top to the bottom. So a part of the
 * fight only needs another view box, and the path of a player stays the same.
 */
interface Point {
  from: number;
  to: number;
  /** From 0 to 1 of the height. */
  height: number;
}

/** The paths of a health that changes in steps. */
export interface HealthPaths {
  /** What the log tells. */
  known: string;
  /** A time in which the health changed without a line in the log. It is the last health before that. */
  estimate: string;
  /** What is below the line. */
  area: string;
}

/**
 * Draws a number of some steps, such as the health. The function gives its height, from 0 to 1. There is a gap where the
 * number or the step is missing.
 */
export function drawHealth(
  steps: readonly HealthStep[],
  heightOf: (step: HealthStep) => number | undefined,
): HealthPaths {
  const points = steps.flatMap((step) => {
    const height = heightOf(step);
    return height === undefined ? [] : { ...step, height };
  });
  return {
    known: drawLines(
      points.map((point) => (point.isEstimate ? { ...point, to: point.from } : point)),
    ),
    estimate: points
      .filter(({ isEstimate }) => isEstimate)
      .map((point) => `M${point.from.toString()},${place(point.height)}H${point.to.toString()}`)
      .join(''),
    area: points.map((point) => drawBlock(point)).join(''),
  };
}

/** Draws a line through steps, which goes up or down where the next one follows at once. */
function drawLines(points: readonly Point[]): string {
  return points
    .map(({ from, to, height }, index) => {
      const last = points[index - 1];
      const start =
        last?.to === from ? `V${place(height)}` : `M${from.toString()},${place(height)}`;
      return `${start}H${to.toString()}`;
    })
    .join('');
}

/** Draws an area of this height, such as for the time in which a player had a buff. It can start above the bottom. */
export function drawBlock({ from, to, height }: Point, bottom = 0): string {
  return `M${from.toString()},${place(bottom)}V${place(height)}H${to.toString()}V${place(bottom)}Z`;
}

/** Draws a line from the bottom up to this height, such as for a hit. */
export function drawTick(time: number, height = 1): string {
  return `M${time.toString()},100V${place(height)}`;
}

/** The heights are from 0 to 1, and the path in percent from the top. */
function place(height: number): string {
  return (100 - 100 * height).toFixed(1).replace('.0', '');
}

/** Draws the damage of each time window until it changes. */
export function drawPressure(
  steps: readonly PressureStep[],
  top: number,
  duration: number,
): string {
  const line = steps
    .map(({ time, amount }) => `H${time.toString()}V${place(amount / top)}`)
    .join('');
  return `M0,100${line}H${duration.toString()}`;
}

/** Something at a single time that consists of several parts, such as the damage of a hit and what shields absorbed. */
export interface Bar<Part extends string> {
  time: number;
  parts: Readonly<Record<Part, number>>;
}

/** Puts what happened in the same millisecond together. */
export function joinBars<Part extends string>(bars: readonly Bar<Part>[]): Bar<Part>[] {
  const joined = new Map<number, Record<Part, number>>();
  for (const { time, parts } of bars) {
    const sums = joined.get(time) ?? { ...parts };
    if (joined.has(time)) {
      for (const part of Object.keys(parts) as Part[]) {
        sums[part] += parts[part];
      }
    }
    joined.set(time, sums);
  }
  return [...joined].map(([time, parts]) => ({ time, parts }));
}

/** Draws the parts of each bar on top of each other, in this order. Gives a path for each of them. */
export function drawBars<Part extends string>(
  bars: readonly Bar<Part>[],
  order: readonly Part[],
  top: number,
): string[] {
  return order.map((part, index) =>
    bars
      .filter(({ parts }) => parts[part] > 0)
      .map(({ time, parts }) => {
        const start = order.slice(0, index).reduce((sum, lower) => sum + parts[lower], 0);
        return `M${time.toString()},${place(start / top)}V${place((start + parts[part]) / top)}`;
      })
      .join(''),
  );
}

/** The height of the highest bar. */
export function findHighestBar(bars: readonly Bar<string>[]): number {
  const heights = bars.map(({ parts }) =>
    Object.values(parts).reduce((sum, amount) => sum + amount, 0),
  );
  return Math.max(0, ...heights);
}
