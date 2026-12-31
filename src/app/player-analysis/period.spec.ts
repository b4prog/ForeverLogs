import {
  findPart,
  joinMoments,
  joinPeriods,
  measurePeriods,
  overlapPeriods,
  type Period,
  removePeriods,
} from './period';

/** Puts the start and the end of each period into an object. */
function list(...periods: [from: number, to: number][]): Period[] {
  return periods.map(([from, to]) => ({ from, to }));
}

describe('joinPeriods', () => {
  it('puts together what overlaps or touches, in the order of time', () => {
    const periods = list([50, 60], [0, 10], [5, 20], [20, 30], [12, 14]);
    expect(joinPeriods(periods)).toEqual(list([0, 30], [50, 60]));
  });

  it('leaves out a pause that is short enough', () => {
    expect(joinPeriods(list([0, 10], [15, 20], [26, 30]), 5)).toEqual(list([0, 20], [26, 30]));
  });

  it('leaves out what took no time, and does not change what it gets', () => {
    const periods = list([0, 10], [5, 20], [30, 30]);
    expect(joinPeriods(periods)).toEqual(list([0, 20]));
    expect(periods).toEqual(list([0, 10], [5, 20], [30, 30]));
  });
});

describe('overlapPeriods', () => {
  it('finds the time that both lists have', () => {
    const [periods, others] = [list([0, 20], [30, 50]), list([10, 35], [45, 60])];
    expect(overlapPeriods(periods, others)).toEqual(list([10, 20], [30, 35], [45, 50]));
    expect(overlapPeriods(periods, list([20, 30]))).toEqual([]);
    expect(overlapPeriods(periods, [])).toEqual([]);
  });
});

describe('removePeriods', () => {
  it.each([
    ['nothing', [], list([10, 50])],
    ['the start', list([0, 20]), list([20, 50])],
    ['the end', list([40, 60]), list([10, 40])],
    ['the middle', list([20, 25], [30, 40]), list([10, 20], [25, 30], [40, 50])],
    ['everything', list([0, 60]), []],
    ['what is somewhere else', list([0, 5], [60, 70]), list([10, 50])],
  ])('takes away %s', (_, others, rest) => {
    expect(removePeriods(list([10, 50]), others)).toEqual(rest);
  });

  it('goes through all periods', () => {
    expect(removePeriods(list([0, 10], [20, 30]), list([5, 25]))).toEqual(list([0, 5], [25, 30]));
  });
});

describe('findPart', () => {
  it('tells how much of some time a list has', () => {
    expect(measurePeriods(list([0, 10], [20, 50]))).toBe(40);
    expect(findPart(list([0, 10], [90, 200]), list([0, 20], [80, 100]))).toBe(0.5);
  });

  it('gives nothing of no time', () => {
    expect(findPart(list([0, 10]), [])).toBe(0);
  });
});

describe('joinMoments', () => {
  it('ends after a moment if the next one comes too late', () => {
    expect(joinMoments([100, 0, 50, 300], 60)).toEqual(list([0, 101], [300, 301]));
  });

  it('measures the pause from one moment to the next one', () => {
    expect(joinMoments([0, 60], 60)).toEqual(list([0, 61]));
    expect(joinMoments([0, 61], 60)).toEqual(list([0, 1], [61, 62]));
  });
});
