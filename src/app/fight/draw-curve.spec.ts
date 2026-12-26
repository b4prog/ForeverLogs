import { drawCurve } from './draw-curve';

describe('drawCurve', () => {
  /** Puts these heights next to each other, with a distance of 3. */
  function draw(...heights: number[]): string {
    return drawCurve(heights.map((y, index) => ({ x: 3 * index, y })));
  }

  /** Reads the height of the line at many places between each two points. */
  function readHeights(path: string): number[][] {
    const [, ...parts] = path.split(/[LC]/).map((part) => part.split(' '));
    const ends = parts.map((part) => part.map((point) => Number(point.split(',')[1])));
    return ends.slice(1).map(([one = 0, two = 0, end = 0], index) => {
      const start = ends[index]?.at(-1) ?? 0;
      return Array.from({ length: 101 }, (_, step) => {
        const [t, rest] = [step / 100, 1 - step / 100];
        return rest ** 3 * start + 3 * rest * t * (rest * one + t * two) + t ** 3 * end;
      });
    });
  }

  it('has no corner, and is flat on a peak and at both ends', () => {
    expect(draw(0, 12, 6, 3)).toBe(
      'L0.00,0.00' +
        'C1.00,0.00 2.00,12.00 3.00,12.00' +
        'C4.00,12.00 5.00,7.33 6.00,6.00' +
        'C7.00,4.67 8.00,3.00 9.00,3.00',
    );
  });

  it.each([
    ['single peaks', [0, 0, 100, 0, 0, 1, 0, 100, 99, 0]],
    ['steps', [5, 5, 80, 80, 81, 81, 0, 0]],
    ['a slope that is steep and then not', [0, 1, 2, 90, 91, 92, 100]],
  ])('never leaves the numbers of %s', (_, heights) => {
    const parts = readHeights(draw(...heights));
    expect(parts).toHaveLength(heights.length - 1);
    for (const [index, part] of parts.entries()) {
      const ends = heights.slice(index, index + 2);
      expect([part[0], part.at(-1)]).toEqual(ends);
      expect(Math.min(...part)).toBeCloseTo(Math.min(...ends));
      expect(Math.max(...part)).toBeCloseTo(Math.max(...ends));
    }
  });

  it('draws a single point', () => {
    expect(draw(7)).toBe('L0.00,7.00');
    expect(draw()).toBe('');
  });
});
