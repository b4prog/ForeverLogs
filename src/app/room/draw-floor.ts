import type { Corners, Point, Room } from './room';

/** In yards. The floor goes this far around everybody. */
const MARGIN = 3;

/** In yards. A gap in the floor stays if a circle with this radius fits in it. Any other gap closes. */
const GAP = 8;

const REACH = MARGIN + GAP;

/** The part of the positions that can be far from the fight, such as those of somebody who runs away. */
const FAR_PART = 0.02;

/** In yards. These positions are left out if they are this much farther away than all the others. */
const MAX_EXTRA = 20;

/** In yards. No fight takes a larger place, so somebody farther away is somewhere else. */
const MAX_RADIUS = 200;

/** A number for each square yard. The cells of a row have increasing x, and each row has a higher y. */
interface Grid {
  /** The place of the first cell. */
  origin: Point;
  width: number;
  values: Float64Array;
}

const SIDES = 4;

/** A cell of the floor, and one of its sides where the floor ends. */
interface EdgeCell {
  cell: number;
  side: number;
}

/**
 * Draws the floor of a room that the site does not know, from where the players were.
 *
 * It takes all the ground that is within reach of somebody, and then its edge comes back most of that way.
 * This closes the gaps between the players, but leaves a larger one, such as around a pillar.
 */
export function drawFloor(positions: readonly Point[]): Room {
  const near = leaveOutFar(positions);
  const grid = makeGrid(near);
  const visited = new Set(near.map((position) => findCell(position, grid)));
  const distances = measureDistances(grid, (cell) => visited.has(cell));
  const depths = measureDistances(grid, (cell) => valueAt(distances, cell) === REACH);
  return { floor: traceEdges(depths) };
}

function leaveOutFar(positions: readonly Point[]): Point[] {
  const middle = findMiddle(positions);
  const distances = sort(positions.map((position) => measureDistance(position, middle)));
  const usual = distances[Math.ceil((1 - FAR_PART) * distances.length) - 1] ?? 0;
  const radius = Math.min(usual + MAX_EXTRA, MAX_RADIUS);
  return positions.filter((position) => measureDistance(position, middle) <= radius);
}

/** Gives a position in the middle of the others. If the raid was in two places, it is in one of them. */
function findMiddle(positions: readonly Point[]): Point {
  const findMedian = (values: number[]) => sort(values)[Math.floor(values.length / 2)] ?? 0;
  const center = {
    x: findMedian(positions.map(({ x }) => x)),
    y: findMedian(positions.map(({ y }) => y)),
  };
  const [first = center] = positions;
  return positions.reduce(
    (nearest, position) =>
      measureDistance(position, center) < measureDistance(nearest, center) ? position : nearest,
    first,
  );
}

function measureDistance(from: Point, to: Point): number {
  return Math.hypot(from.x - to.x, from.y - to.y);
}

function sort(values: number[]): number[] {
  return values.sort((value, other) => value - other);
}

/** Makes a grid whose outer cells are out of reach. */
function makeGrid(positions: Point[]): Grid {
  const [minX, maxX] = findLimits(positions.map(({ x }) => x));
  const [minY, maxY] = findLimits(positions.map(({ y }) => y));
  const width = maxX - minX + 1;
  const values = new Float64Array(width * (maxY - minY + 1));
  return { origin: { x: minX, y: minY }, width, values };
}

function findLimits(values: number[]): [number, number] {
  const sorted = sort(values);
  const spare = REACH + 1;
  return [Math.floor(sorted[0] ?? 0) - spare, Math.ceil(sorted.at(-1) ?? 0) + spare];
}

function findCell({ x, y }: Point, { origin, width }: Grid): number {
  return Math.round(y - origin.y) * width + Math.round(x - origin.x);
}

function valueAt({ values }: Grid, cell: number): number {
  return values[cell] ?? 0;
}

/** Tells for each cell how far the next target is, up to the reach. */
function measureDistances(grid: Grid, isTarget: (cell: number) => boolean): Grid {
  const inRow = measureInRows(grid, isTarget);
  const values = inRow.map((_, cell) => {
    let nearest = REACH;
    for (let rows = -REACH; rows <= REACH; rows += 1) {
      const across = inRow[cell + rows * grid.width] ?? REACH;
      nearest = Math.min(nearest, Math.hypot(rows, across));
    }
    return nearest;
  });
  return { ...grid, values };
}

/** Only counts the targets in the same row. Each row starts and ends out of reach of the others. */
function measureInRows({ values }: Grid, isTarget: (cell: number) => boolean): Float64Array {
  const distances = values.map((_, cell) => (isTarget(cell) ? 0 : REACH));
  const shorten = (cell: number, neighbor: number) => {
    distances[cell] = Math.min(distances[cell] ?? 0, (distances[neighbor] ?? REACH) + 1);
  };
  for (let cell = 1; cell < distances.length; cell += 1) {
    shorten(cell, cell - 1);
  }
  for (let cell = distances.length - 2; cell >= 0; cell -= 1) {
    shorten(cell, cell + 1);
  }
  return distances;
}

/** Finds the lines where the floor is just deep enough. They go around it, and around each hole in it. */
function traceEdges(depths: Grid): Corners[] {
  const traced = new Set<number>();
  const edges: Corners[] = [];
  depths.values.forEach((_, cell) => {
    // Each edge goes around something, so it has at least one cell with this side.
    const start = { cell, side: 0 };
    if (isEdge(depths, start) && !traced.has(keyOf(start))) {
      edges.push(traceEdge(depths, start, traced));
    }
  });
  return edges;
}

/** Goes along an edge until it is back at the start. */
function traceEdge(depths: Grid, start: EdgeCell, traced: Set<number>): Corners {
  const corners: number[] = [];
  for (let edge = start; !traced.has(keyOf(edge)); edge = findNext(depths, edge)) {
    traced.add(keyOf(edge));
    corners.push(...findCorner(depths, edge));
  }
  return corners;
}

/** The edge goes on at the cell ahead, or around a corner. */
function findNext(depths: Grid, { cell, side }: EdgeCell): EdgeCell {
  const turned = (side + 1) % SIDES;
  const ahead = neighborOf(depths, { cell, side: turned });
  const beside = neighborOf(depths, { cell: ahead, side });
  if (isFloor(depths, beside)) {
    return { cell: beside, side: (side + SIDES - 1) % SIDES };
  }
  return isFloor(depths, ahead) ? { cell: ahead, side } : { cell, side: turned };
}

/** The place between both cells where the floor is just deep enough. */
function findCorner(depths: Grid, edge: EdgeCell): [number, number] {
  const { origin, width } = depths;
  const neighbor = neighborOf(depths, edge);
  const [inside, outside] = [valueAt(depths, edge.cell), valueAt(depths, neighbor)];
  const part = (inside - GAP) / (inside - outside);
  const between = (from: number, to: number) => from + part * (to - from);
  return [
    origin.x + between(edge.cell % width, neighbor % width),
    origin.y + between(Math.floor(edge.cell / width), Math.floor(neighbor / width)),
  ];
}

function isEdge(depths: Grid, edge: EdgeCell): boolean {
  return isFloor(depths, edge.cell) && !isFloor(depths, neighborOf(depths, edge));
}

function isFloor(depths: Grid, cell: number): boolean {
  return valueAt(depths, cell) >= GAP;
}

/** The sides of a cell follow each other around it. */
function neighborOf({ width }: Grid, { cell, side }: EdgeCell): number {
  return cell + ([1, width, -1, -width][side] ?? 0);
}

function keyOf({ cell, side }: EdgeCell): number {
  return SIDES * cell + side;
}
