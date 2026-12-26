import { drawHeat, SHARES } from './draw-heat';

describe('drawHeat', () => {
  /** From 0 to 90 yards to the north, and from 0 to 90 yards to the east. */
  const BOX = { x: 0, y: -90, width: 90, height: 90 };

  const stay = (x: number, y: number, times: number) =>
    Array.from({ length: times }, () => ({ x, y }));

  /** How many separate places each area has. */
  function countParts(places: { x: number; y: number }[]) {
    const heat = drawHeat(places, BOX);
    return Object.fromEntries(
      (heat?.areas ?? []).map(({ share, path }) => [share, path.split('Z').length - 1]),
    );
  }

  it('has the smallest area with each part of the time', () => {
    // 70%, 20%, 7% and 3% of the time. A place counts as soon as its middle is higher than the edges of the others.
    const places = [...stay(20, -20, 70), ...stay(70, -20, 20), ...stay(70, -70, 7)];
    const parts = countParts([...places, ...stay(20, -70, 3)]);
    expect(parts).toEqual({ 95: 4, 80: 3, 60: 2, 40: 1, 20: 1 });
  });

  it('goes from the largest area to the smallest one', () => {
    const widths = drawHeat(stay(45, -45, 10), BOX)?.areas.map(({ path }) => {
      const easts = path.slice(1, -1).split('L').map(Number.parseFloat);
      return Math.max(...easts) - Math.min(...easts);
    });
    expect(widths).toHaveLength(SHARES.length);
    expect(widths).toEqual([...(widths ?? [])].sort((width, other) => other - width));
    expect(new Set(widths).size).toBe(SHARES.length);
  });

  it.each([
    ['northwest', 80, -10],
    ['north', 80, -45],
    ['northeast', 80, -80],
    ['west', 45, -10],
    ['center', 45, -45],
    ['southeast', 10, -80],
  ])('tells that the most time was spent in the %s', (peak, x, y) => {
    expect(drawHeat([...stay(x, y, 5), ...stay(30, -30, 1)], BOX)?.peak).toBe(peak);
  });

  it('has nothing without a place in the box', () => {
    expect(drawHeat([], BOX)).toBeUndefined();
    expect(drawHeat(stay(200, 200, 5), BOX)).toBeUndefined();
  });
});
