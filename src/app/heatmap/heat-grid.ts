import type { Point } from '../room/room';
import type { Box } from '../room/room-box';

/**
 * How much time was spent around each point of a grid. As in an SVG, x grows to the east and y to the south.
 */
export interface HeatGrid {
  /** Where the first point is. */
  x: number;
  y: number;
  /** How far each point is from the next one, in yards. */
  size: number;
  /** How many points a row has. */
  columns: number;
  /** One row after the other, from the north to the south. There is nothing at the edges of the grid. */
  values: Float64Array;
}

/** In yards. With less detail, zooming in would show corners, and a straight run would have steps. */
const SIZE = 0.5;

/** In points. How far the time at a place spreads around it, as the standard deviation of a normal curve. */
const SPREAD = 2 / SIZE;

/**
 * In points. What is left further away is less than a thousandth of the middle. With more, the largest area
 * around a dense group would end in a straight line there.
 */
const REACH = 4 * SPREAD;

/** In points. The grid is larger than the drawing by this on each side, so that nothing reaches its edges. */
const MARGIN = REACH + 2;

/** What a place gives to the points at each distance in a row, which adds up to 1. */
const WEIGHTS = findWeights();

/** Adds up the places in a box. Each of them stands for the same time. */
export function measureHeat(places: readonly Point[], box: Box): HeatGrid {
  const [x, y] = [box.x - MARGIN * SIZE, box.y - MARGIN * SIZE];
  const columns = Math.ceil(box.width / SIZE) + 2 * MARGIN + 1;
  const rows = Math.ceil(box.height / SIZE) + 2 * MARGIN + 1;
  const values = new Float64Array(columns * rows);
  for (const place of places) {
    const [east, south] = [-place.y - box.x, -place.x - box.y];
    if (east >= 0 && east <= box.width && south >= 0 && south <= box.height) {
      const index =
        columns * (Math.round(south / SIZE) + MARGIN) + Math.round(east / SIZE) + MARGIN;
      values[index] = (values[index] ?? 0) + 1;
    }
  }
  return { x, y, size: SIZE, columns, values: spread(spread(values, 1), columns) };
}

/** Spreads each value along a row or a column, whose neighbors are this many values apart. */
function spread(values: Float64Array, distance: number): Float64Array {
  const result = new Float64Array(values.length);
  values.forEach((value, index) => {
    if (value === 0) {
      return;
    }
    WEIGHTS.forEach((weight, position) => {
      const neighbor = index + (position - REACH) * distance;
      result[neighbor] = (result[neighbor] ?? 0) + weight * value;
    });
  });
  return result;
}

function findWeights(): number[] {
  const weights = Array.from({ length: 2 * REACH + 1 }, (_, index) =>
    Math.exp(-((index - REACH) ** 2) / (2 * SPREAD ** 2)),
  );
  const sum = weights.reduce((total, weight) => total + weight, 0);
  return weights.map((weight) => weight / sum);
}
