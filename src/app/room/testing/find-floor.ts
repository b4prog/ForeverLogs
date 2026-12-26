import { edgesOf, type Point, type Room } from '../room';

/** Gives a function that tells whether a place is on the floor of a room. */
export function findFloor(room: Room): (place: Point) => boolean {
  const edges = room.floor.flatMap((outline) => edgesOf(outline));
  return ({ x, y }) => {
    const edgesToTheNorth = edges.filter(({ from, to }) => {
      const isBeside = from.y > y === to.y > y;
      return !isBeside && x < from.x + ((y - from.y) / (to.y - from.y)) * (to.x - from.x);
    });
    return edgesToTheNorth.length % 2 === 1;
  };
}
