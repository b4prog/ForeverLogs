import {
  BOSS,
  cast,
  death,
  heal,
  MAGE,
  state,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import type { Check } from './check';
import { after, inventRaid, runCheck } from './testing/invented-raid';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
const ADVICE = { advice: 'Use it.' };

/** The mage has this power after a cast: its type, its amount, its maximum and what the cast cost. */
function castWith(second: number, power: string): string {
  return after(second, cast(mage, { power }));
}

describe('checkComboPoints', () => {
  const COMBO_POINTS: Check = { kind: 'comboPoints', ...ADVICE };

  function gain(source: string, target: string, amounts: string): string {
    return `SPELL_ENERGIZE,${source},${target},11294,"Sinister Strike",1,${state(target)},${amounts}`;
  }

  it('counts the points that came on top of the five', () => {
    const events = [
      after(5, gain(mage, mage, '1.0000,0.0000,4,5')),
      after(10, gain(mage, mage, '1.0000,1.0000,4,5')),
      after(15, gain(mage, mage, '0.0000,2.0000,4,5')),
      // What a finishing move uses, energy, and the points of somebody else.
      after(20, gain(mage, mage, '-5.0000,0.0000,4,5')),
      after(25, gain(mage, mage, '40.0000,0.0000,3,100')),
      after(30, gain(warlock, warlock, '0.0000,1.0000,4,5')),
    ];
    const finding = runCheck(COMBO_POINTS, inventRaid(events));
    expect(finding).toMatchObject({ value: 0.6, done: 3, possible: 5, rating: 'poor' });
    expect(finding?.moments?.map(({ time, spell }) => [time / 1000, spell?.name])).toEqual([
      [10, 'Sinister Strike'],
      [15, 'Sinister Strike'],
    ]);
  });

  it('has nothing to tell about a player who never got any', () => {
    expect(runCheck(COMBO_POINTS, inventRaid([after(1, cast(mage))]))).toBeUndefined();
  });
});

describe('checkMana', () => {
  function check(...events: string[]) {
    return runCheck({ kind: 'mana', ...ADVICE }, inventRaid(events))?.value;
  }

  it('tells how much mana was left at the end', () => {
    expect(check(castWith(5, '0,900,1000,0'), castWith(50, '0,500,1000,200'))).toBe(0.3);
  });

  it('tells nothing about a player who died, or who has no mana', () => {
    expect(check(castWith(5, '0,900,1000,0'), after(50, death(mage)))).toBeUndefined();
    expect(check(castWith(5, '1,900,1000,0'))).toBeUndefined();
  });
});

describe('checkOverhealing', () => {
  function check(...events: string[]) {
    return runCheck({ kind: 'overhealing', ...ADVICE }, inventRaid(events))?.value;
  }

  it('tells which part of the healing nobody needed', () => {
    const events = [
      after(5, heal(mage, warlock, { amount: 300, overhealing: 0 })),
      after(10, heal(mage, mage, { amount: 100, overhealing: 100 })),
      after(15, heal(warlock, mage, { amount: 500, overhealing: 500 })),
    ];
    expect(check(...events)).toBe(0.25);
  });

  it('has nothing to tell about a player who healed nobody', () => {
    expect(check(after(5, heal(warlock, mage)))).toBeUndefined();
    expect(check(after(5, heal(boss, boss)), after(6, cast(mage)))).toBeUndefined();
  });
});
