import { rate } from './finding';

describe('rate', () => {
  it.each([
    [1, 'good'],
    [0.9, 'good'],
    [0.89, 'fair'],
    [0.75, 'fair'],
    [0.74, 'poor'],
  ])('rates %d as %s if more is better', (value, rating) => {
    expect(rate(value, { good: 0.9, fair: 0.75 })).toBe(rating);
  });

  it.each([
    [0, 'good'],
    [0.1, 'good'],
    [0.11, 'fair'],
    [0.2, 'fair'],
    [0.21, 'poor'],
  ])('rates %d as %s if less is better', (value, rating) => {
    expect(rate(value, { good: 0.1, fair: 0.2 })).toBe(rating);
  });

  it('has nothing between good and poor if both limits are the same', () => {
    expect([1, 0].map((value) => rate(value, { good: 1, fair: 1 }))).toEqual(['good', 'poor']);
  });
});
