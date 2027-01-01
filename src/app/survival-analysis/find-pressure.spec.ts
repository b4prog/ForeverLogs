import { findPeak, findPressure, type PressureStep } from './find-pressure';

/** Hits of 900 at the pull, of 600 after a second and of 1,200 after three. */
const HITS = [
  { time: 0, amount: 900 },
  { time: 1000, amount: 600 },
  { time: 3000, amount: 1200 },
];

describe('findPressure', () => {
  /** The damage of the window that ends at a time. */
  function sumAt(steps: readonly PressureStep[], time: number): number | undefined {
    return steps.filter((step) => step.time <= time).at(-1)?.amount;
  }

  it('adds up the hits of a window without those at its start', () => {
    const steps = findPressure(HITS, 3000);
    expect(sumAt(steps, 3000)).toBe(1800);
    // So the damage per second of the last 3 seconds is 600, and the hit at the pull is no longer there.
    expect((sumAt(steps, 3000) ?? 0) / 3).toBe(600);
  });

  it('never rises before a hit', () => {
    const steps = findPressure(HITS, 3000);
    expect(steps).toEqual([
      { time: 0, amount: 900 },
      { time: 1000, amount: 1500 },
      { time: 3000, amount: 1800 },
      { time: 4000, amount: 1200 },
      { time: 6000, amount: 0 },
    ]);
    expect(sumAt(steps, 2999)).toBe(1500);
  });

  it('adds up hits of the same millisecond at once', () => {
    const twice = [
      { time: 500, amount: 100 },
      { time: 500, amount: 250 },
    ];
    expect(findPressure(twice, 1000)).toEqual([
      { time: 500, amount: 350 },
      { time: 1500, amount: 0 },
    ]);
  });

  it('is empty without any hit', () => {
    expect(findPressure([], 3000)).toEqual([]);
  });
});

describe('findPeak', () => {
  it('finds the end of the window with the most damage', () => {
    expect(findPeak(HITS, 3000)).toEqual({ time: 3000, amount: 1800 });
    expect(findPeak(HITS, 500)).toEqual({ time: 3000, amount: 1200 });
  });

  it('takes the first one of several', () => {
    const same = [
      { time: 0, amount: 500 },
      { time: 9000, amount: 500 },
    ];
    expect(findPeak(same, 3000)).toEqual({ time: 0, amount: 500 });
  });

  it('gives nothing without any damage', () => {
    expect(findPeak([], 3000)).toBeUndefined();
    expect(findPeak([{ time: 1000, amount: 0 }], 3000)).toBeUndefined();
  });
});
