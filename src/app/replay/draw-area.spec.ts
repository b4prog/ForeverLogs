import type { Circle, Cone } from '../mechanics/mechanic';
import { drawArea, placeArea } from './draw-area';

const POOL: Circle = { kind: 'circle', radius: 10 };
const BREATH: Cone = { kind: 'cone', angle: 40, reach: 20 };

/** The end of a line. It tells how far that is from the middle, and how many degrees to the east of the north. */
interface End {
  x: number;
  y: number;
  distance: number;
  turn: number;
}

/** The ends of each line of a hatching. */
function readLines(hatching: string): [start: End, end: End][] {
  return hatching
    .split('M')
    .slice(1)
    .map((line) => {
      const [start = '', end = ''] = line.split('L');
      return [readEnd(start), readEnd(end)];
    });
}

function readEnd(text: string): End {
  const [x = NaN, y = NaN] = text.split(' ').map(Number);
  return { x, y, distance: Math.hypot(x, y), turn: (Math.atan2(x, -y) * 180) / Math.PI };
}

describe('drawArea', () => {
  it('draws a circle', () => {
    expect(drawArea(POOL).outline).toBe(
      'M0.00 -10.00A10 10 0 0 1 0.00 10.00A10 10 0 0 1 0.00 -10.00Z',
    );
  });

  it.each([
    [2, 2],
    [9, 10],
    [9.5, 10],
    [10, 12],
    [19, 22],
  ])('fills a circle of %d yards with %i lines from side to side', (radius, count) => {
    const lines = readLines(drawArea({ kind: 'circle', radius }).hatching);
    expect(lines).toHaveLength(count);
    for (const [start, end] of lines) {
      expect(start.distance).toBeCloseTo(radius, 1);
      expect(end.distance).toBeCloseTo(radius, 1);
      // They go up to the right.
      expect(end.x).toBeGreaterThan(start.x);
      expect(start.y - end.y).toBeCloseTo(end.x - start.x, 1);
    }
    const offsets = lines.map(([{ x, y }]) => (x + y) * Math.SQRT1_2);
    const gaps = offsets.slice(1).map((offset, index) => offset - (offsets[index] ?? NaN));
    gaps.forEach((gap) => {
      expect(gap).toBeCloseTo(1.75, 1);
    });
  });

  it.each([
    [6, 12],
    [5, 4],
    [4.5, 4],
    [10, 32],
  ])('fills a circle of %d yards that helps with %i plus signs', (radius, count) => {
    const { outline, hatching } = drawArea({ kind: 'circle', radius, isHelpful: true });
    expect(outline).toBe(drawArea({ kind: 'circle', radius }).outline);
    const lines = readLines(hatching);
    expect(lines).toHaveLength(2 * count);
    const middles = lines.map(([start, end]) => [(start.x + end.x) / 2, (start.y + end.y) / 2]);
    lines.forEach(([start, end], index) => {
      const size = [end.x - start.x, end.y - start.y];
      expect(size).toEqual(index % 2 === 0 ? [1.5, 0] : [0, 1.5]);
      // The two lines of a sign cross in the middle of both.
      expect(middles[index]).toEqual(middles[index - (index % 2)]);
      expect(Math.max(start.distance, end.distance)).toBeLessThan(radius);
      // The icon is in the middle of the circle.
      expect(Math.min(start.distance, end.distance)).toBeGreaterThan(1.5);
    });
    expect(new Set(middles.map(String)).size).toBe(count);
  });

  it('draws a cone, which points to the north', () => {
    expect(drawArea({ kind: 'cone', angle: 30, reach: 20 }).outline).toBe(
      'M0 0L-10.00 -17.32A20 20 0 0 1 10.00 -17.32Z',
    );
  });

  it.each([
    [90, '0'],
    [91, '1'],
  ])('takes the right way around a cone of %d degrees to each side', (angle, isWide) => {
    expect(drawArea({ kind: 'cone', angle, reach: 20 }).outline).toContain(`A20 20 0 ${isWide} 1`);
  });

  it('fills a cone with lines that go away from its tip', () => {
    const lines = readLines(drawArea(BREATH).hatching);
    for (const [start, end] of lines) {
      expect(start.distance).toBeCloseTo(5, 1);
      expect(end.distance).toBeCloseTo(20, 1);
      expect(Math.abs(end.turn - start.turn)).toBeLessThan(0.1);
    }
    const turns = lines.map(([, end]) => Math.round(end.turn));
    expect(turns).toEqual([-39, -33, -27, -21, -15, -9, -3, 3, 9, 15, 21, 27, 33, 39]);
  });
});

describe('placeArea', () => {
  /** Where the drawing puts what is a yard to the north of the middle of the area. */
  function findNorth(transform: string): number[] {
    const [x = NaN, y = NaN, turn = NaN] = (transform.match(/-?[\d.]+/g) ?? []).map(Number);
    const angle = (turn * Math.PI) / 180;
    return [x + Math.sin(angle), y - Math.cos(angle)].map((value) => Math.round(value * 100) / 100);
  }

  it.each([
    ['north', 0, [-5, -31]],
    ['west', Math.PI / 2, [-6, -30]],
    ['south', Math.PI, [-5, -29]],
    ['east', (3 * Math.PI) / 2, [-4, -30]],
  ])('turns a cone to the %s, where its enemy looks', (_, facing, north) => {
    expect(findNorth(placeArea(BREATH, { x: 30, y: 5, facing }))).toEqual(north);
  });

  it('turns a cone the other way if it is behind its enemy', () => {
    const sweep: Cone = { ...BREATH, isBehind: true };
    const places = [0, Math.PI / 2, Math.PI].map((facing) =>
      findNorth(placeArea(sweep, { x: 30, y: 5, facing })),
    );
    expect(places).toEqual([
      [-5, -29],
      [-4, -30],
      [-5, -31],
    ]);
  });

  it('does not turn a circle', () => {
    expect(placeArea(POOL, { x: 30, y: -5, facing: 2 })).toBe('translate(5.00 -30.00)');
  });
});
