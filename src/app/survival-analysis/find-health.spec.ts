import {
  BOSS,
  cast,
  death,
  heal,
  hit,
  MAGE,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import { findHealthAt, type HealthStep } from './find-health';
import { survive } from './testing/invented-survival';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

/** From when to when a health was there, in seconds, and how much it was. */
function read(steps: readonly HealthStep[]) {
  return steps.map(({ from, to, health, isEstimate }) => [
    from / 1000,
    to / 1000,
    health,
    ...(isEstimate ? ['estimate'] : []),
  ]);
}

describe('findSamples', () => {
  it('has the health before and after each event', () => {
    const { samples } = survive(
      after(1, hit(boss, mage, { health: 700 }, { amount: 300 })),
      after(2, heal(warlock, mage, { amount: 250, overhealing: 50 }, { health: 900 })),
      after(3, cast(mage, { health: 900 })),
    );
    expect(samples.map(({ time, before, after: left, max }) => [time, before, left, max])).toEqual([
      [1000, 1000, 700, 1000],
      [2000, 700, 900, 1000],
      [3000, 900, 900, 1000],
    ]);
  });

  it('has nothing if the log never shows the player', () => {
    const { samples, steps } = survive(after(5, hit(boss, warlock)));
    expect(samples).toEqual([]);
    expect(steps).toEqual([]);
  });

  it('leaves a maximum out that does not fit to the health', () => {
    const { samples } = survive(
      after(1, cast(mage, { health: 900 })),
      // The player got more health, but this event still has the old maximum.
      after(2, cast(mage, { health: 950 })),
      after(3, cast(mage, { health: 950, maxHealth: 2000 })),
      after(4, cast(mage, { health: 2100, maxHealth: 2000 })),
      after(5, cast(mage, { health: 2100, maxHealth: 0 })),
    );
    expect(samples.map(({ max }) => max)).toEqual([1000, undefined, 2000, undefined, undefined]);
  });

  it('has nothing after the hit that took the last health', () => {
    const { samples } = survive(
      after(1, hit(boss, mage, { health: 0 }, { amount: 900, overkill: 200 })),
      after(1, hit(boss, mage, { health: 0 }, { amount: 500, overkill: 500 })),
      after(1.1, death(mage)),
    );
    expect(samples.map(({ before, after: left }) => [before, left])).toEqual([[700, 0]]);
  });
});

describe('findSteps', () => {
  it('keeps the health until the next event, but has none before the first one', () => {
    const { steps } = survive(
      after(3, hit(boss, mage, { health: 700 }, { amount: 300 })),
      after(20, hit(boss, mage, { health: 600 }, { amount: 100 })),
      after(21, cast(mage, { health: 600 })),
    );
    expect(read(steps)).toEqual([
      [3, 20, 700],
      [20, 21, 600],
      // Nothing tells what came later.
      [21, 26, 600, 'estimate'],
    ]);
  });

  it('has a gap if the health changed without an event and then stayed unknown', () => {
    const { steps } = survive(
      after(3, hit(boss, mage, { health: 700 })),
      after(20, cast(mage, { health: 400 })),
      after(22, cast(mage, { health: 500 })),
      after(23, cast(mage, { health: 500 })),
    );
    expect(read(steps)).toEqual([
      [3, 8, 700, 'estimate'],
      [20, 22, 400, 'estimate'],
      [22, 23, 500],
      [23, 28, 500, 'estimate'],
    ]);
  });

  it('starts anew with each life', () => {
    const { steps } = survive(
      after(1, hit(boss, mage, { health: 500 })),
      after(2, hit(boss, mage, { health: 0 }, { amount: 500 })),
      after(2.1, death(mage)),
      after(12, cast(mage, { health: 200 })),
      after(58, cast(mage, { health: 200 })),
    );
    expect(read(steps)).toEqual([
      [1, 2, 500],
      [2, 2.1, 0, 'estimate'],
      [12, 58, 200],
      [58, 60, 200, 'estimate'],
    ]);
  });
});

describe('findHealthAt', () => {
  it('gives the health at a time, or nothing while it is unknown', () => {
    const { steps } = survive(
      after(3, hit(boss, mage, { health: 700 }, { amount: 300 })),
      after(20, hit(boss, mage, { health: 600 }, { amount: 100 })),
    );
    const at = (time: number) => findHealthAt(steps, time)?.health;
    expect([2999, 3000, 19_999, 20_000, 30_000].map(at)).toEqual([
      ...[undefined, 700, 700, 600, undefined],
    ]);
  });
});

describe('findLosses', () => {
  it('finds what the player lost without an event', () => {
    const { losses } = survive(
      after(3, hit(boss, mage, { health: 700 }, { amount: 300 })),
      after(5, cast(mage, { health: 450 })),
      after(6, hit(boss, mage, { health: 300 }, { amount: 100 })),
      after(8, cast(mage, { health: 900 })),
    );
    expect(losses.map(({ time, before, after: left }) => [time, before, left])).toEqual([
      [5000, 700, 450],
      [6000, 450, 400],
    ]);
  });

  it('does not take another maximum for a loss', () => {
    const { losses } = survive(
      after(3, cast(mage, { health: 2000, maxHealth: 2000 })),
      after(4, cast(mage, { health: 1000, maxHealth: 2000 })),
      after(5, cast(mage, { health: 1000, maxHealth: 1000 })),
      after(6, cast(mage, { health: 500, maxHealth: 800 })),
    );
    expect(losses).toEqual([]);
  });
});
