import { measureHeat } from './heat-grid';

describe('measureHeat', () => {
  /** From 0 to 30 yards to the north, and from 0 to 20 yards to the east. */
  const BOX = { x: 0, y: -30, width: 20, height: 30 };

  /** Where the highest value is, and how much there is in all. */
  function measure(...places: { x: number; y: number }[]) {
    const { x, y, size, columns, values } = measureHeat(places, BOX);
    const peak = values.indexOf(Math.max(...values));
    return {
      peak: [x + size * (peak % columns), y + size * Math.floor(peak / columns)],
      sum: values.reduce((total, value) => total + value, 0),
      values,
      edges: values.filter((_, index) => {
        const column = index % columns;
        const isSide = column === 0 || column === columns - 1;
        return isSide || index < columns || index >= values.length - columns;
      }),
    };
  }

  it('has the most time where the places are, with north at the top', () => {
    const { peak, sum } = measure({ x: 25, y: -4 }, { x: 25, y: -4 }, { x: 3, y: -15 });
    expect(peak).toEqual([4, -25]);
    expect(sum).toBeCloseTo(3);
  });

  it.each([
    ['northwest', 30, 0],
    ['southeast', 0, -20],
  ])('has all the time of a place in the %s corner, but nothing at the edges', (_, x, y) => {
    const { peak, sum, edges } = measure({ x, y });
    expect(peak.map((value) => value + 0)).toEqual([-y + 0, -x + 0]);
    expect(sum).toBeCloseTo(1);
    expect(edges.every((value) => value === 0)).toBe(true);
  });

  it('leaves out what is outside of the box', () => {
    const outside = [
      { x: 31, y: -4 },
      { x: -1, y: -4 },
      { x: 9, y: 1 },
      { x: 9, y: -21 },
    ];
    expect(measure(...outside).sum).toBe(0);
  });
});
