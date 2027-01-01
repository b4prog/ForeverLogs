import { placeNames } from './place-names';

describe('placeNames', () => {
  const death = (place: number) => ({ place, isDeath: true });
  const back = (place: number) => ({ place, isDeath: false });
  const rowsOf = (...marks: Parameters<typeof placeNames>[0]) =>
    placeNames(marks).map(({ row }) => row);

  it('has the name of a death before its line, and the one of a return after it', () => {
    expect(placeNames([death(40), back(50)])).toEqual([
      { isBefore: true, row: 0 },
      { isBefore: false, row: 0 },
    ]);
  });

  it('keeps the names inside of the timeline', () => {
    const sides = placeNames([death(2), back(99), death(100), back(0)]);
    expect(sides.map(({ isBefore }) => isBefore)).toEqual([false, true, true, false]);
  });

  it('puts names in different rows if they would meet', () => {
    // A player who comes back and dies again a few seconds later.
    expect(rowsOf(death(52), back(58), death(62))).toEqual([0, 0, 1]);
    expect(rowsOf(death(50), death(50.5), death(51))).toEqual([0, 1, 2]);
  });

  it('uses the first row again as soon as there is room', () => {
    expect(rowsOf(death(30), death(35), death(60), death(90))).toEqual([0, 1, 0, 0]);
  });

  it('gives the places in the order of the marks', () => {
    expect(rowsOf(death(35), death(30))).toEqual([1, 0]);
    expect(placeNames([])).toEqual([]);
  });
});
