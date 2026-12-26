import { type Corners, edgesOf, type Frame, type Point, pointsOf } from './room';

/** The edges of outlines, as path data. */
interface EdgePaths {
  walls: string;
  /** Where the outline only ends because the drawing does. */
  openings: string;
}

/** Gives a line as the path data of an SVG, where x grows to the east and y to the south. */
export function drawLine(corners: Corners): string {
  return `M${pointsOf(corners).map(drawPoint).join('L')}`;
}

export function drawShape(outlines: readonly Corners[]): string {
  return outlines.map((outline) => `${drawLine(outline)}Z`).join('');
}

/** Tells the walls from the edges where the place goes on. */
export function drawEdges(outlines: readonly Corners[], frame?: Frame): EdgePaths {
  const paths: EdgePaths = { walls: '', openings: '' };
  for (const outline of outlines) {
    let last: keyof EdgePaths | undefined;
    for (const { from, to } of edgesOf(outline)) {
      const type = isOpening(from, to, frame) ? 'openings' : 'walls';
      paths[type] += `${type === last ? '' : `M${drawPoint(from)}`}L${drawPoint(to)}`;
      last = type;
    }
  }
  return paths;
}

/** Without a frame, nobody knows what comes after the floor. */
function isOpening(from: Point, to: Point, frame?: Frame): boolean {
  if (!frame) {
    return true;
  }
  const { south, north, east, west } = frame;
  const isAlong = (side: number, key: keyof Point) => from[key] === side && to[key] === side;
  return isAlong(south, 'x') || isAlong(north, 'x') || isAlong(east, 'y') || isAlong(west, 'y');
}

function drawPoint({ x, y }: Point): string {
  return `${(-y).toFixed(1)} ${(-x).toFixed(1)}`;
}
