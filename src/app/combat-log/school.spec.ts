import { ALL_SCHOOLS, ARCANE, FIRE, FROST, HOLY, MAGIC, NATURE, PHYSICAL, SHADOW } from './school';

describe('the schools of damage', () => {
  const MAGICAL = [HOLY, FIRE, NATURE, FROST, SHADOW, ARCANE];

  it('each have a bit of their own, as in the log', () => {
    expect([PHYSICAL, ...MAGICAL]).toEqual([1, 2, 4, 8, 16, 32, 64]);
  });

  it('are all magic but the physical one', () => {
    expect(MAGIC).toBe(MAGICAL.reduce((sum, school) => sum + school, 0));
    expect(MAGIC & PHYSICAL).toBe(0);
    expect(ALL_SCHOOLS).toBe(127);
  });
});
