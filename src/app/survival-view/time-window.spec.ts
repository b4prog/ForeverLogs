import {
  centerRange,
  isInWindow,
  openWindow,
  placeIn,
  rangeAroundDeath,
  scaleRange,
  shiftRange,
  timeAt,
  viewBoxOf,
} from './time-window';

describe('a time window', () => {
  const WINDOW = { start: 10_000, end: 30_000 };

  it('has the seconds that the visitor chose, and the very end after the last one', () => {
    expect(openWindow({ from: 10, to: 30 }, 60_500)).toEqual(WINDOW);
    expect(openWindow({ from: 50, to: 60 }, 60_500)).toEqual({ start: 50_000, end: 60_500 });
  });

  it.each([
    [10_000, 0],
    [15_000, 25],
    [30_000, 100],
    [0, -50],
    [40_000, 150],
  ])('has the time %d at %d %% of its width', (time, place) => {
    expect(placeIn(WINDOW, time)).toBe(place);
  });

  it('finds the time at a place, and the first or the last one beyond it', () => {
    expect([0, 0.25, 1, -3, 4].map((part) => timeAt(WINDOW, part))).toEqual([
      ...[10_000, 15_000, 30_000, 10_000, 30_000],
    ]);
  });

  it('has its first and its last moment', () => {
    const times = [9999, 10_000, 30_000, 30_001];
    expect(times.filter((time) => isInWindow(WINDOW, time))).toEqual([10_000, 30_000]);
  });

  it('shows its part of a path that has the whole fight', () => {
    expect(viewBoxOf(WINDOW)).toBe('10000 0 20000 100');
  });
});

describe('scaleRange', () => {
  const RANGE = { from: 20, to: 40 };

  it('shows less or more around a time', () => {
    expect(scaleRange(RANGE, 0.5, 30, 60)).toEqual({ from: 25, to: 35 });
    expect(scaleRange(RANGE, 2, 30, 60)).toEqual({ from: 10, to: 50 });
  });

  it('never goes beyond the fight', () => {
    expect(scaleRange(RANGE, 2, 10, 60)).toEqual({ from: 0, to: 40 });
    expect(scaleRange(RANGE, 2, 55, 60)).toEqual({ from: 20, to: 60 });
    expect(scaleRange(RANGE, 20, 30, 60)).toEqual({ from: 0, to: 60 });
  });

  it('always shows at least a second', () => {
    expect(scaleRange({ from: 20, to: 21 }, 0.5, 20.5, 60)).toEqual({ from: 20, to: 21 });
  });
});

describe('shiftRange', () => {
  it('moves by a part of what is there', () => {
    expect(shiftRange({ from: 20, to: 40 }, 0.5, 60)).toEqual({ from: 30, to: 50 });
    expect(shiftRange({ from: 20, to: 40 }, -0.5, 60)).toEqual({ from: 10, to: 30 });
  });

  it('moves by a second at least, and stops at the ends of the fight', () => {
    expect(shiftRange({ from: 20, to: 21 }, 0.25, 60)).toEqual({ from: 21, to: 22 });
    expect(shiftRange({ from: 5, to: 25 }, -0.5, 60)).toEqual({ from: 0, to: 20 });
    expect(shiftRange({ from: 35, to: 55 }, 0.5, 60)).toEqual({ from: 40, to: 60 });
  });
});

describe('centerRange', () => {
  it('keeps the length, and has the time in the middle as far as the fight allows', () => {
    const range = { from: 0, to: 10 };
    expect(centerRange(range, 30_000, 60)).toEqual({ from: 25, to: 35 });
    expect(centerRange(range, 2000, 60)).toEqual({ from: 0, to: 10 });
    expect(centerRange(range, 59_000, 60)).toEqual({ from: 50, to: 60 });
  });
});

describe('rangeAroundDeath', () => {
  it('has the 10 seconds before a death and the 3 seconds after it', () => {
    expect(rangeAroundDeath(30_000, 60_000)).toEqual({ from: 20, to: 33 });
    // A part of a second counts as a whole one, so that nothing is missing.
    expect(rangeAroundDeath(30_500, 60_000)).toEqual({ from: 20, to: 34 });
  });

  it('ends with the fight, and starts with it', () => {
    expect(rangeAroundDeath(4000, 60_000)).toEqual({ from: 0, to: 7 });
    expect(rangeAroundDeath(59_000, 60_000)).toEqual({ from: 49, to: 60 });
  });
});
