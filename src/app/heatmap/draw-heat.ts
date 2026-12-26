import type { Point } from '../room/room';
import type { Box } from '../room/room-box';
import { drawContour } from './draw-contour';
import { type HeatGrid, measureHeat } from './heat-grid';

/**
 * The parts of the time that the heatmap has a color for, in percent. The last 5% are left out: a place that
 * somebody only ran through would make the area much larger.
 */
export const SHARES = [95, 80, 60, 40, 20] as const;

/** The smallest area where players spent a part of their time. */
export interface HeatArea {
  share: (typeof SHARES)[number];
  /** As the path data of an SVG. */
  path: string;
}

export interface Heat {
  /** From the largest to the smallest one. Each of them is inside of the one before. */
  areas: HeatArea[];
  /** Where the most time was spent, such as `northwest`. */
  peak: string;
}

/**
 * Shows where players were most of the time. A scale of the time itself would not work: players who stand
 * on top of each other at the boss would make all other places look empty.
 *
 * Gives nothing if there is no place in the box.
 */
export function drawHeat(places: readonly Point[], box: Box): Heat | undefined {
  const grid = measureHeat(places, box);
  const values = grid.values
    .filter((value) => value > 0)
    .sort()
    .reverse();
  if (values.length === 0) {
    return undefined;
  }
  const areas = SHARES.map((share) => ({
    share,
    path: drawContour(grid, findLevel(values, share / 100)),
  }));
  return { areas, peak: findPeak(grid, values[0] ?? 0, box) };
}

/** Finds the value that the highest values have at least if they add up to this part of all. */
function findLevel(values: Float64Array, part: number): number {
  const total = values.reduce((sum, value) => sum + value, 0);
  let sum = 0;
  return values.find((value) => (sum += value) >= part * total) ?? 0;
}

function findPeak({ x, y, size, columns, values }: HeatGrid, highest: number, box: Box): string {
  const index = values.indexOf(highest);
  const east = (x + size * (index % columns) - box.x) / box.width;
  const south = (y + size * Math.floor(index / columns) - box.y) / box.height;
  const name = nameThird(south, 'north', 'south') + nameThird(east, 'west', 'east');
  return name || 'center';
}

/** Gives nothing for the third in the middle. */
function nameThird(part: number, first: string, last: string): string {
  if (part < 1 / 3) {
    return first;
  }
  return part > 2 / 3 ? last : '';
}
