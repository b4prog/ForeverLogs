import { drawContour } from './draw-contour';

describe('drawContour', () => {
  /** A grid whose northwest corner is at 10, 20. */
  const grid = (...rows: number[][]) => ({
    ...{ x: 10, y: 20, size: 1, columns: rows[0]?.length ?? 0 },
    values: Float64Array.from(rows.flat()),
  });

  /** The corners of each line, in the order of their names. The start of a line does not matter. */
  const linesOf = (path: string) =>
    path
      .split('Z')
      .filter((line) => line !== '')
      .map((line) => line.slice(1).split('L').sort());

  it('goes around a point, closer to it with a higher level', () => {
    const point = grid([0, 0, 0], [0, 4, 0], [0, 0, 0]);
    expect(linesOf(drawContour(point, 2))).toEqual([
      ['10.50 21.00', '11.00 20.50', '11.00 21.50', '11.50 21.00'],
    ]);
    expect(linesOf(drawContour(point, 3))).toEqual([
      ['10.75 21.00', '11.00 20.75', '11.00 21.25', '11.25 21.00'],
    ]);
  });

  it('draws the corners in the order in which they follow each other', () => {
    const point = grid([0, 0, 0], [0, 4, 0], [0, 0, 0]);
    expect(drawContour(point, 2)).toMatch(/^M(\d+\.\d\d \d+\.\d\dL?){4}Z$/);
    const corners = drawContour(point, 2).slice(1, -1).split('L');
    // Opposite corners are never next to each other.
    const [first, , third] = corners.map((corner) => corner.split(' ').map(Number));
    expect([(first?.[0] ?? 0) + (third?.[0] ?? 0), (first?.[1] ?? 0) + (third?.[1] ?? 0)]).toEqual([
      22, 42,
    ]);
  });

  it('draws each area, and the hole in one', () => {
    const areas = grid(
      [0, 0, 0, 0, 0, 0, 0],
      [0, 2, 2, 2, 0, 0, 0],
      [0, 2, 0, 2, 0, 2, 0],
      [0, 2, 2, 2, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
    );
    expect(linesOf(drawContour(areas, 1)).map(({ length }) => length)).toEqual([12, 4, 4]);
  });

  it('connects two points that only touch at a corner', () => {
    const points = grid([0, 0, 0, 0], [0, 2, 0, 0], [0, 0, 2, 0], [0, 0, 0, 0]);
    expect(linesOf(drawContour(points, 1)).map(({ length }) => length)).toEqual([8]);
  });

  it('knows how far the points of the grid are apart', () => {
    const point = { ...grid([0, 0, 0], [0, 4, 0], [0, 0, 0]), size: 0.5 };
    expect(linesOf(drawContour(point, 2))).toEqual([
      ['10.25 20.50', '10.50 20.25', '10.50 20.75', '10.75 20.50'],
    ]);
  });

  it('draws nothing if no value is that high', () => {
    expect(drawContour(grid([0, 0, 0], [0, 4, 0], [0, 0, 0]), 5)).toBe('');
  });
});
