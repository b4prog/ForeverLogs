import { BOSS, cast, death, hit, MAGE, unit } from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import { summarizeSurvival } from './summarize-survival';
import { survive } from './testing/invented-survival';

describe('summarizeSurvival', () => {
  const [mage, boss] = [unit(MAGE), unit(BOSS)];

  it('finds the lowest health while alive, the largest hit and the worst 3 seconds', () => {
    const survival = survive(
      after(1, hit(boss, mage, { health: 800 }, { amount: 200 })),
      after(2, hit(boss, mage, { health: 150 }, { amount: 650 })),
      after(5, cast(mage, { health: 600 })),
      after(9, hit(boss, mage, { health: 0 }, { amount: 700, overkill: 100 })),
      after(9.1, death(mage)),
    );
    const { lowest, largest, peak } = summarizeSurvival(survival, survival.impacts);
    expect(lowest).toMatchObject({ time: 2000, after: 150 });
    expect(largest).toMatchObject({ time: 9000, amount: 700 });
    expect(peak).toEqual({ time: 2000, amount: 850 });
  });

  it('only looks at the chosen hits, but always at all of the health', () => {
    const survival = survive(
      after(1, hit(boss, mage, { health: 800 }, { amount: 200 })),
      after(2, hit(boss, mage, { health: 150 }, { amount: 650 })),
    );
    const { lowest, largest, peak } = summarizeSurvival(survival, survival.impacts.slice(0, 1));
    expect(lowest?.after).toBe(150);
    expect(largest?.amount).toBe(200);
    expect(peak?.amount).toBe(200);
  });

  it('has nothing if the log tells nothing', () => {
    const survival = survive();
    expect(summarizeSurvival(survival, survival.impacts)).toEqual({});
  });
});
