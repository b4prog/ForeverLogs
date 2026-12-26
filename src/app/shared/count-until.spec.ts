import { countUntil } from './count-until';

describe('countUntil', () => {
  it('counts the items up to a time, with those at that time', () => {
    const items = [10, 20, 20, 30, 45].map((time) => ({ time }));
    const count = (time: number) => countUntil(items, time, (item) => item.time);
    expect([9, 10, 19, 20, 29, 30, 44, 45, 100].map(count)).toEqual([0, 1, 1, 3, 3, 4, 4, 5, 5]);
  });

  it('counts nothing without items', () => {
    expect(countUntil([], 10, Number)).toBe(0);
  });
});
