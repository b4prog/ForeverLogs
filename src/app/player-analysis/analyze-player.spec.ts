import {
  BOSS,
  cast,
  combatantInfo,
  debuff,
  MAGE,
  melee,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { analyzePlayer, findAbility, findGoal } from './analyze-player';
import type { Check, UptimeCheck } from './check';
import type { Spec } from './spec';
import { after, inventRaid, runCheck } from './testing/invented-raid';

const CURSE: UptimeCheck = {
  kind: 'uptime',
  aura: { name: 'Sunder Armor', ids: [11597] },
  on: 'enemy',
  advice: 'Renew it.',
};
const CASTING: Check = { kind: 'casting', advice: 'Cast more.' };

describe('analyzePlayer', () => {
  const raid = inventRaid([
    after(0, combatantInfo(MAGE, 1482, [], MAGE, { talents: [[7, 1]] })),
    after(1, cast(unit(MAGE))),
    after(30, debuff('APPLIED', unit(MAGE), unit(BOSS))),
  ]);

  it('starts with the checks of the specialization, and goes on with those for everybody', () => {
    const spec: Spec = {
      playerClass: 'Mage',
      tree: 'Frost',
      role: 'damage',
      isMelee: false,
      checks: [CURSE, CASTING],
    };
    const kinds = analyzePlayer(raid, MAGE, spec).map(({ check }) => check.kind);
    expect(kinds).toEqual(['uptime', 'casting', 'dead', 'flask', 'food', 'potions']);
    const others = analyzePlayer(raid, MAGE).map(({ check }) => check.kind);
    expect(others).toEqual(['dead', 'flask', 'food', 'potions']);
  });

  it('only runs the checks for the talents of the player', () => {
    const isThere = (changes: Partial<Check>) =>
      runCheck({ ...CURSE, ...changes } as Check, raid) !== undefined;
    expect([isThere({ needs: 7 }), isThere({ needs: 8 })]).toEqual([true, false]);
    expect([isThere({ excludedBy: 7 }), isThere({ excludedBy: 8 })]).toEqual([false, true]);
  });

  it('rates what has a goal, and only informs about the rest', () => {
    expect(runCheck(CURSE, raid)).toMatchObject({ value: 0.5, rating: 'poor' });
    expect(runCheck({ ...CURSE, goal: { good: 0.5, fair: 0.3 } }, raid)?.rating).toBe('good');
    const info = runCheck({ ...CURSE, isInfo: true }, raid);
    expect(info?.value).toBe(0.5);
    expect(info?.rating).toBeUndefined();
  });

  it('does not rate what the log cannot tell for sure', () => {
    const flask: Check = { kind: 'flask', advice: 'Drink it.' };
    expect(runCheck(flask, raid)).toMatchObject({ value: 0, isUncertain: true, rating: undefined });
  });

  it('only counts the time next to an enemy for a check that needs one', () => {
    const swings = [10, 15, 20].map((second) => after(second, melee(unit(WARLOCK), unit(BOSS))));
    const curse = after(15, debuff('APPLIED', unit(MAGE), unit(BOSS)));
    const fight = inventRaid([...swings, curse]);
    expect(runCheck(CURSE, fight)?.value).toBeCloseTo(45 / 60);
    expect(runCheck({ ...CURSE, isMelee: true }, fight)?.value).toBeCloseTo(5 / 10);
  });

  it('has the spell of the check as the log has it', () => {
    expect(runCheck(CURSE, raid)?.spell?.name).toBe('Sunder Armor');
    expect(
      runCheck({ ...CURSE, aura: { name: 'Curse', ids: [901] } }, raid)?.spell,
    ).toBeUndefined();
    expect(runCheck(CASTING, raid)?.spell).toBeUndefined();
  });
});

describe('findGoal', () => {
  it('takes the goal of the check, or the usual one of its kind', () => {
    const goal = { good: 0.5, fair: 0.3 };
    expect(findGoal({ ...CASTING, goal })).toBe(goal);
    expect(findGoal(CASTING)).toEqual({ good: 0.8, fair: 0.65 });
  });
});

describe('findAbility', () => {
  const [ability, aura] = ['Fire Blast', 'Hot Streak'].map((name) => ({ name, ids: [901] }));

  it('finds what a check is about', () => {
    const advice = 'Use it.';
    const fallback = { name: '', ids: [] };
    const [usedBy = fallback, buff = fallback] = [ability, aura];
    expect(findAbility({ kind: 'timing', ability: usedBy, when: [], advice })).toBe(ability);
    expect(findAbility({ kind: 'proc', aura: buff, usedBy, advice })).toBe(aura);
    expect(findAbility(CASTING)).toBeUndefined();
  });
});
