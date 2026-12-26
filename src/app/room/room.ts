/**
 * The corners of a shape or of a line, as `[x, y, x, y, …]` in yards. As in `UnitState`, x grows to the
 * north and y to the west.
 */
export type Corners = readonly number[];

/** A part of the floor that stands out, such as a hill or water. Players can go there. */
export interface Area {
  /** Such as `Hill`. */
  name: string;
  isWater?: boolean;
  outlines: readonly Corners[];
}

/** The sides of a drawing. North has the highest x, and west has the highest y. */
export interface Frame {
  south: number;
  north: number;
  east: number;
  west: number;
}

/** The place of a fight, seen from above. */
export interface Room {
  /**
   * What goes around the ground that players can stand on, and around each obstacle in it. So a place is on
   * the floor if it is inside of an odd number of these outlines.
   */
  floor: readonly Corners[];
  /**
   * Where the drawing ends. An edge of the floor that lies on it is no wall, because the place goes on
   * there.
   *
   * Missing if the floor is only where the raid went. Then no edge of it is known to be a wall.
   */
  frame?: Frame;
  area?: Area;
  /** Steps and low edges, which stop nobody. These are lines, so they do not close. */
  steps?: readonly Corners[];
}

export interface Point {
  x: number;
  y: number;
}

export function pointsOf(corners: Corners): Point[] {
  return Array.from({ length: corners.length / 2 }, (_, index) => ({
    x: corners[2 * index] ?? 0,
    y: corners[2 * index + 1] ?? 0,
  }));
}

export interface Edge {
  from: Point;
  to: Point;
}

/** The edges of a shape. The last one goes back to the first corner. */
export function edgesOf(outline: Corners): Edge[] {
  const points = pointsOf(outline);
  return points.map((from, index) => ({ from, to: points[(index + 1) % points.length] ?? from }));
}
