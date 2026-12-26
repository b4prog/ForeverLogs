import { drawFloor } from './draw-floor';
import { edgesOf, type Point, pointsOf } from './room';
import { findFloor } from './testing/find-floor';

describe('drawFloor', () => {
  const MIDDLE = { x: 700, y: -40 };

  /** Players that are this far from the middle, all around it. */
  function circle(radius: number): Point[] {
    return Array.from({ length: 100 }, (_, index) => {
      const angle = (index / 100) * 2 * Math.PI;
      return {
        x: MIDDLE.x + radius * Math.cos(angle),
        y: MIDDLE.y + radius * Math.sin(angle),
      };
    });
  }

  /** The lowest and the highest x and y of the floor, in whole yards. */
  function measure(positions: Point[]) {
    const corners = drawFloor(positions).floor.flatMap(pointsOf);
    const limitsOf = (values: number[]) =>
      [Math.min(...values), Math.max(...values)].map((value) => Math.round(value));
    return { x: limitsOf(corners.map(({ x }) => x)), y: limitsOf(corners.map(({ y }) => y)) };
  }

  it('goes a bit around everybody, and knows no wall', () => {
    const positions = [MIDDLE, { x: 710, y: -40 }];
    expect(measure(positions)).toEqual({ x: [697, 713], y: [-43, -37] });
    expect(drawFloor(positions).frame).toBeUndefined();
  });

  it('closes a small gap between players, but not a large one', () => {
    const [near, far] = [
      [MIDDLE, { x: 714, y: -40 }],
      [MIDDLE, { x: 718, y: -40 }],
    ];
    expect(drawFloor(near).floor).toHaveLength(1);
    expect(findFloor(drawFloor(near))({ x: 707, y: -40 })).toBe(true);
    expect(drawFloor(far).floor).toHaveLength(2);
    expect(findFloor(drawFloor(far))({ x: 709, y: -40 })).toBe(false);
  });

  it('leaves out something large that everybody walks around', () => {
    const isFloor = findFloor(drawFloor(circle(12)));
    expect(isFloor(MIDDLE)).toBe(false);
    expect(circle(12).every(isFloor)).toBe(true);
    expect(findFloor(drawFloor(circle(11)))(MIDDLE)).toBe(true);
  });

  it('has an edge without stairs', () => {
    const [edge = []] = drawFloor(circle(30)).floor;
    const directions = edgesOf(edge)
      .filter(({ from, to }) => from.x !== to.x || from.y !== to.y)
      .map(({ from, to }) => Math.atan2(to.y - from.y, to.x - from.x));
    const turns = directions.map((direction, index) => direction - (directions.at(index - 1) ?? 0));
    const sharpestTurn = Math.acos(Math.min(...turns.map((turn) => Math.cos(turn))));
    expect(sharpestTurn).toBeLessThan(Math.PI / 6);
  });

  it('leaves out the few who run far away, but not a part of the raid', () => {
    const away = { x: 700, y: 20 };
    expect(measure([...circle(9), away]).y).toEqual([-52, -28]);
    expect(measure([...circle(9), away, away, away, away]).y).toEqual([-52, 23]);
  });

  it('keeps the few who are only a bit away from the others', () => {
    expect(measure([MIDDLE, ...circle(9), { x: 725, y: -40 }]).x).toEqual([688, 728]);
  });

  it('draws one of two places if the raid was in both', () => {
    const [here, there] = [
      { x: 700, y: 1000 },
      { x: 2000, y: -40 },
    ];
    expect(measure([here, here, there, there])).toEqual({ x: [1997, 2003], y: [-43, -37] });
  });

  it('does not draw many miles for somebody who is in another place', () => {
    expect(measure([MIDDLE, MIDDLE, { x: 1e6, y: -40 }]).x).toEqual([697, 703]);
  });
});
