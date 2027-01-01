import { findNearest } from './track';

describe('findNearest', () => {
  const THINGS = [{ time: 1000 }, { time: 2000 }, { time: 2100 }];

  it('finds the nearest one within reach', () => {
    expect(findNearest(THINGS, 2040, 500)).toBe(THINGS[1]);
    expect(findNearest(THINGS, 2060, 500)).toBe(THINGS[2]);
    expect(findNearest(THINGS, 1000, 0)).toBe(THINGS[0]);
  });

  it('finds nothing farther away', () => {
    expect(findNearest(THINGS, 1500, 499)).toBeUndefined();
    expect(findNearest(THINGS.slice(3), 1500, 499)).toBeUndefined();
  });
});
