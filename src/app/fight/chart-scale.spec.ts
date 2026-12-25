import {
  countPerSecond,
  countTimes,
  findHighest,
  findSecond,
  findTicks,
  findTimes,
  toPercent,
} from './chart-scale';

describe('countPerSecond', () => {
  it('has a value for each second of a short fight', () => {
    const hits = [
      { time: 0, amount: 100 },
      { time: 999, amount: 50 },
      { time: 2000, amount: 30 },
    ];
    expect(countPerSecond(hits, 4000)).toEqual([150, 0, 30, 0]);
  });

  it('has a limited number of values for a long fight', () => {
    const values = countPerSecond([{ time: 3000, amount: 300 }], 160_000);
    expect(values).toHaveLength(80);
    // Each value is for 2 seconds.
    expect(values.slice(0, 3)).toEqual([0, 150, 0]);
  });

  it('keeps the killing blow, which is at the very end', () => {
    const values = countPerSecond([{ time: 2500, amount: 100 }], 2500);
    expect(values).toEqual([0, 0, expect.closeTo(120)]);
  });
});

describe('countTimes', () => {
  it('counts the times in each second of a short fight', () => {
    expect(countTimes([0, 999, 1000, 3999, 4000], 4000)).toEqual([2, 1, 0, 2]);
  });

  it('has a limited number of values for a long fight', () => {
    const values = countTimes([3999, 4000, 5999], 160_000);
    expect(values).toHaveLength(80);
    expect(values.slice(0, 4)).toEqual([0, 1, 2, 0]);
  });
});

describe('findHighest', () => {
  it('has the highest number in each second of a short fight', () => {
    const periods = [
      { from: 0, to: 1000, count: 1 },
      { from: 1000, to: 2200, count: 0 },
      { from: 2200, to: 2300, count: 3 },
      { from: 2300, to: 4000, count: 2 },
    ];
    expect(findHighest(periods, 4000)).toEqual([1, 0, 3, 2]);
  });

  it('has a limited number of values for a long fight', () => {
    const values = findHighest([{ from: 3000, to: 5000, count: 7 }], 160_000);
    expect(values).toHaveLength(80);
    // Each value is for 2 seconds.
    expect(values.slice(0, 4)).toEqual([0, 7, 7, 0]);
  });
});

describe('toPercent', () => {
  it('tells where a second is, and puts the last one at the end', () => {
    expect([0, 10, 40].map((second) => toPercent(second, 40_800))).toEqual([
      0,
      expect.closeTo(24.51),
      100,
    ]);
  });
});

describe('findSecond', () => {
  it.each([
    [50, 0],
    [150, 10],
    [450, 40],
    [20, 0],
    [900, 40],
  ])('finds the second at the pixel %d, which can be outside of the chart', (clientX, second) => {
    const chart = document.createElement('div');
    // jsdom does not have a layout.
    chart.getBoundingClientRect = () => new DOMRect(50, 0, 400, 10);
    expect(findSecond(new PointerEvent('pointermove', { clientX }), chart, 40_000)).toBe(second);
  });
});

describe('findTicks', () => {
  it.each([
    [
      [1200, 6000],
      [0, 2000, 4000, 6000],
    ],
    [[6700], [0, 2000, 4000, 6000, 8000]],
    [[410], [0, 200, 400, 600]],
    [[9500], [0, 5000, 10_000]],
    [[24_000], [0, 10_000, 20_000, 30_000]],
    [
      [0, 0],
      [0, 1, 2, 3, 4],
    ],
  ])('covers %j with the round values %j', (values, ticks) => {
    expect(findTicks(values)).toEqual(ticks);
  });
});

describe('findTimes', () => {
  it.each([
    [1, [0, 1]],
    [9, [0, 2, 4, 6, 8]],
    [160, [0, 30, 60, 90, 120, 150]],
    [199, [0, 60, 120, 180]],
    [2400, [0, 600, 1200, 1800, 2400]],
  ])('covers %d seconds with the round times %j', (lastSecond, times) => {
    expect(findTimes(lastSecond)).toEqual(times);
  });
});
