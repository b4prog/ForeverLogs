import type { HeatGrid } from './heat-grid';

/**
 * Draws a line around everything on a grid that has at least this value, as the path data of an SVG. There
 * can be several such areas, and holes in them.
 *
 * Between two points of the grid, the line is where the value would be if it changed evenly. So it is smooth.
 * This is the method called marching squares.
 */
export function drawContour(grid: HeatGrid, level: number): string {
  const steps = findSteps(grid, level);
  let path = '';
  for (const first of steps.keys()) {
    const corners: string[] = [];
    let side: number | undefined = first;
    while (side !== undefined) {
      const next = steps.get(side);
      // Each step belongs to a single line, which ends where it started.
      steps.delete(side);
      if (next !== undefined) {
        corners.push(placeOn(grid, side, level));
      }
      side = next;
    }
    path += `M${corners.join('L')}Z`;
  }
  return path;
}

/**
 * Finds how the lines cross each square between four points: the side where a line comes in, with the one
 * where it goes out.
 *
 * The number of a side is twice the index of the point where it starts, and one more if it goes to the south
 * instead of the east.
 */
function findSteps({ columns, values }: HeatGrid, level: number): Map<number, number> {
  const steps = new Map<number, number>();
  for (let point = 0; point < values.length - columns - 1; point += 1) {
    // Clockwise, from the northwest. The last point of a row makes no square, but nothing is there.
    const corners = [point, point + 1, point + columns + 1, point + columns];
    const isIn = corners.map((corner) => (values[corner] ?? 0) >= level);
    if (isIn.every((value) => value === isIn[0])) {
      continue;
    }
    const sides = [2 * point, 2 * (point + 1) + 1, 2 * (point + columns), 2 * point + 1];
    const crossed = sides.flatMap((side, index) => {
      const isLeaving = isIn[index] === true;
      return isLeaving === isIn[(index + 1) % 4] ? [] : { side, isLeaving };
    });
    crossed.forEach(({ side, isLeaving }, index) => {
      const next = crossed[(index + 1) % crossed.length];
      if (isLeaving && next) {
        steps.set(side, next.side);
      }
    });
  }
  return steps;
}

/** Where the value is at this level on a side of a square. */
function placeOn({ x, y, size, columns, values }: HeatGrid, side: number, level: number): string {
  const from = Math.floor(side / 2);
  const isToSouth = side % 2 === 1;
  const [value, other] = [values[from] ?? 0, values[from + (isToSouth ? columns : 1)] ?? 0];
  const part = (level - value) / (other - value);
  const east = x + size * ((from % columns) + (isToSouth ? 0 : part));
  const south = y + size * (Math.floor(from / columns) + (isToSouth ? part : 0));
  return `${east.toFixed(2)} ${south.toFixed(2)}`;
}
