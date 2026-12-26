import { type Point, pointsOf, type Room } from './room';

/** A part of the ground in the coordinates of an SVG, where x grows to the east and y to the south. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** In yards. This much of what nobody knows is around a floor from a log. */
const MARGIN = 5;

/** Finds how large the floor of a room is. */
export function measureFloor({ floor }: Room): Box {
  const corners = floor.flatMap(pointsOf);
  const [west, east] = findLimits(corners.map(({ y }) => -y));
  const [north, south] = findLimits(corners.map(({ x }) => -x));
  return { x: west, y: north, width: east - west, height: south - north };
}

/** Finds what the drawing of a room shows. */
export function findBox(room: Room): Box {
  const { x, y, width, height } = measureFloor(room);
  const margin = room.frame ? 0 : MARGIN;
  return {
    x: x - margin,
    y: y - margin,
    width: width + 2 * margin,
    height: height + 2 * margin,
  };
}

/**
 * Where a point is in a box, in percent of the width from the left and of the height from the top. Gives
 * nothing if it is outside.
 */
export function placeIn(box: Box, point: Point): { left: number; top: number } | undefined {
  const left = (100 * (-point.y - box.x)) / box.width;
  const top = (100 * (-point.x - box.y)) / box.height;
  const isInside = [left, top].every((part) => part >= 0 && part <= 100);
  return isInside ? { left, top } : undefined;
}

function findLimits(values: number[]): [number, number] {
  return [Math.min(...values), Math.max(...values)];
}
