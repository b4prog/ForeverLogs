import {
  countSeconds,
  formatTime,
  isInRange,
  measureFight,
  rangeBetween,
  readRange,
  wholeFight,
  writeRange,
} from './time-range';

describe('the part of a fight', () => {
  /** In milliseconds: 2 min 40 s and a little more. */
  const duration = 160_400;
  const whole = { from: 0, to: 160 };

  it('is the whole fight, up to its last second', () => {
    expect(wholeFight(duration)).toEqual(whole);
  });

  it('takes at least a second', () => {
    expect(measureFight({ startTime: 5000, endTime: 5000 + duration })).toBe(duration);
    expect(measureFight({ startTime: 5000, endTime: 5300 })).toBe(1000);
    expect(wholeFight(1000)).toEqual({ from: 0, to: 1 });
  });

  it.each([
    ['the whole fight', whole, 160.4],
    ['a part in the middle', { from: 30, to: 75 }, 45],
    ['the last part', { from: 150, to: 160 }, 10.4],
  ])('knows how long %s takes', (_, range, seconds) => {
    expect(countSeconds(range, duration)).toBeCloseTo(seconds);
  });

  it('has the times from its start to just before its end', () => {
    const times = [29_999, 30_000, 74_999, 75_000];
    const found = times.filter((time) => isInRange(time, { from: 30, to: 75 }, duration));
    expect(found).toEqual([30_000, 74_999]);
  });

  it('has the very end of the fight if it goes up to the last second', () => {
    expect(isInRange(duration, whole, duration)).toBe(true);
    expect(isInRange(duration, { from: 0, to: 159 }, duration)).toBe(false);
  });

  it.each([
    ['takes every second that the times touch', 30.2, 74.1, { from: 30, to: 75 }],
    ['has its times in any order', 74.1, 30.2, { from: 30, to: 75 }],
    ['is at least a second', 30, 30, { from: 30, to: 31 }],
    ['does not go past the end', 120.5, 160.4, { from: 120, to: 160 }],
    ['is the last second at the very end', 160.4, 160.4, { from: 159, to: 160 }],
  ])('%s', (_, time, otherTime, range) => {
    expect(rangeBetween(time, otherTime, duration)).toEqual(range);
  });

  it.each([
    [{ from: null, to: null }, whole],
    [
      { from: 30, to: null },
      { from: 30, to: 160 },
    ],
    [
      { from: null, to: 75 },
      { from: 0, to: 75 },
    ],
    [
      { from: 30, to: 75 },
      { from: 30, to: 75 },
    ],
  ])('is %j in the address of the page', (address, range) => {
    const text = (value: number | null) => value?.toString() ?? null;
    expect(writeRange(range, duration)).toEqual(address);
    expect(readRange(text(address.from), text(address.to), duration)).toEqual(range);
  });

  it.each([
    ['75', '30'],
    ['30', '30'],
    ['-5', '30'],
    ['30', '161'],
    ['30.5', '75'],
    ['pull', '75'],
  ])('is the whole fight if the address has an invalid one: from %s to %s', (from, to) => {
    expect(readRange(from, to, duration)).toEqual(whole);
  });

  it.each([
    [0, '0:00'],
    [9.9, '0:09'],
    [65, '1:05'],
    [600, '10:00'],
  ])('shows %d seconds as %s', (seconds, text) => {
    expect(formatTime(seconds)).toBe(text);
  });
});
