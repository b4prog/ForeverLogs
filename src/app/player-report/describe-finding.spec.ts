import type { Check } from '../player-analysis/check';
import type { Finding, Loss, Result } from '../player-analysis/finding';
import { describeFinding } from './describe-finding';

const ADVICE = { advice: 'Use it.' };
const FROSTBOLT = { name: 'Frostbolt', ids: [116] };
const COOLDOWN = { seconds: 10 };
const USE: Check = { kind: 'use', ability: FROSTBOLT, cooldown: COOLDOWN, ...ADVICE };
const UPTIME: Check = { kind: 'uptime', aura: FROSTBOLT, on: 'enemy', ...ADVICE };
const STANCES = { of: 'stance', auras: { name: 'Battle Stance', ids: [2457] } } as const;

/** Puts a finding into words. It has a rating, unless the check only informs. */
function describeResult(check: Check, result: Partial<Result>, changes: Partial<Finding> = {}) {
  const rating = check.isInfo ? undefined : 'good';
  return describeFinding({ check, value: 0, rating, ...result, ...changes });
}

function loss(amount: number, isChange = false): Loss {
  return { from: 0, to: 0, amount, isChange };
}

describe('describeFinding', () => {
  it.each<[string, Check, Partial<Result>, string, string | undefined]>([
    ['an uptime', UPTIME, { value: 0.623 }, '62.3% of the time on an enemy', '90% or more'],
    [
      'an uptime with stacks',
      { ...UPTIME, on: 'raid', stacks: 5 },
      { value: 0.5 },
      '50.0% of the time on somebody in the raid with 5 stacks',
      '90% or more',
    ],
    [
      'an uptime on the player',
      { ...UPTIME, on: 'player', goal: { good: 0.65, fair: 0.4 } },
      { value: 1 },
      '100.0% of the time',
      '65% or more',
    ],
    ['uses', USE, { value: 0.5, done: 5, possible: 11 }, '5 of 11 possible uses', '9 or more'],
    [
      'uses whose goal is a whole number',
      // The computer gets 55.00000000000001 for it.
      { ...USE, goal: { good: 0.55, fair: 0.3 } },
      { value: 0.55, done: 55, possible: 100 },
      '55 of 100 possible uses',
      '55 or more',
    ],
    [
      'buffs that were used',
      { kind: 'proc', aura: FROSTBOLT, usedBy: FROSTBOLT, ...ADVICE },
      { value: 0.5, done: 5, possible: 10 },
      '5 of 10 times',
      '9 or more',
    ],
    [
      'casts at the right moment',
      { kind: 'timing', ability: FROSTBOLT, when: [], ...ADVICE },
      { value: 1, done: 4, possible: 4 },
      '4 of 4 casts',
      '4 or more',
    ],
    [
      'casts that came too early',
      { kind: 'renewal', aura: FROSTBOLT, duration: COOLDOWN, rest: 3, ...ADVICE },
      { value: 0.1, done: 2, possible: 25 },
      '2 of 25 casts',
      '2 or fewer',
    ],
    [
      'lost energy',
      { kind: 'loss', resource: 'energy', ...ADVICE },
      { value: 0.052, done: 1234.4, losses: [loss(1000), loss(234.4)] },
      '5.2% of the energy, about 1,234',
      '5% or less',
    ],
    [
      'lost rage',
      { kind: 'loss', resource: 'rage', change: STANCES, ...ADVICE },
      { value: 0.1, done: 45, losses: [loss(20), loss(15, true), loss(10, true)] },
      '10.0% of the rage, about 45. Changes of stance cost 25 of it',
      '5% or less',
    ],
    [
      'rage that only a full bar cost',
      { kind: 'loss', resource: 'rage', change: STANCES, ...ADVICE },
      { value: 0.1, done: 20, losses: [loss(20)] },
      '10.0% of the rage, about 20',
      '5% or less',
    ],
    [
      'no lost mana',
      { kind: 'loss', resource: 'mana', isInfo: true, ...ADVICE },
      { value: 0, done: 0, losses: [] },
      'None',
      undefined,
    ],
    [
      'lost combo points',
      { kind: 'comboPoints', ...ADVICE },
      { value: 0.1, done: 10, possible: 100 },
      '10 of 100',
      '5 or fewer',
    ],
    ['casting', { kind: 'casting', ...ADVICE }, { value: 0.7 }, '70.0% of the time', '80% or more'],
    [
      'stopped casts',
      { kind: 'stoppedCasts', ...ADVICE },
      { value: 0.1, done: 3, possible: 30 },
      '3 of 30 casts',
      '3 or fewer',
    ],
    [
      'attacks',
      { kind: 'attacking', ...ADVICE },
      { value: 1 },
      '100.0% of the time',
      '90% or more',
    ],
    ['a pet', { kind: 'pet', ...ADVICE }, { value: 0.8 }, '80.0% of the time', '90% or more'],
    [
      'overhealing',
      { kind: 'overhealing', ...ADVICE },
      { value: 0.3 },
      '30.0% of the healing',
      undefined,
    ],
    ['mana', { kind: 'mana', ...ADVICE }, { value: 0.25 }, '25.0% left', undefined],
    [
      'a life',
      { kind: 'dead', ...ADVICE },
      { value: 0, done: 0, possible: 0 },
      'Did not die',
      undefined,
    ],
    [
      'a death at the end of a wipe',
      { kind: 'dead', ...ADVICE },
      { value: 0, done: 0, possible: 1 },
      'Only died after the raid fell apart',
      undefined,
    ],
    [
      'a death',
      { kind: 'dead', ...ADVICE },
      { value: 0.2, done: 1, possible: 2 },
      '1 death, dead for 20.0% of the time',
      undefined,
    ],
    [
      'avoidable damage',
      { kind: 'avoidable', ...ADVICE },
      { value: 2, done: 10, damage: 12_345, average: 4.96 },
      '10 hits and 12,345 damage. The average player had 5.0 hits',
      '3 hits or fewer',
    ],
    [
      'a single avoidable hit',
      { kind: 'avoidable', ...ADVICE },
      { value: 1, done: 1, damage: 500, average: 1 },
      '1 hit and 500 damage. The average player had 1.0 hits',
      'none',
    ],
    [
      'no avoidable damage',
      { kind: 'avoidable', ...ADVICE },
      { value: 0, done: 0, damage: 0, average: 1.5 },
      'None. The average player had 1.5 hits',
      '1 hit or fewer',
    ],
    ['food', { kind: 'food', ...ADVICE }, { value: 1 }, 'Well fed at the pull', undefined],
    ['no food', { kind: 'food', ...ADVICE }, { value: 0 }, 'Not well fed at the pull', undefined],
    [
      'no flask',
      { kind: 'flask', ...ADVICE },
      { spells: [] },
      'The log shows none at the pull',
      undefined,
    ],
    [
      'no elixir',
      { kind: 'elixirs', isInfo: true, ...ADVICE },
      { spells: [] },
      'The log shows none at the pull',
      undefined,
    ],
    ['no potion', { kind: 'potions', ...ADVICE }, { done: 0, spells: [] }, 'None', undefined],
    [
      'enchantments',
      { kind: 'enchants', ...ADVICE },
      { value: 0.7, done: 7, possible: 10, slots: [0, 14, 15], optionalSlots: [] },
      '7 of 10 items. Missing: head, back and main hand',
      undefined,
    ],
    [
      'all enchantments',
      { kind: 'enchants', ...ADVICE },
      { value: 1, done: 10, possible: 10, slots: [], optionalSlots: [] },
      '10 of 10 items',
      undefined,
    ],
    [
      'all enchantments that count',
      { kind: 'enchants', ...ADVICE },
      { value: 1, done: 10, possible: 10, slots: [], optionalSlots: [2] },
      '10 of 10 items. Also possible: shoulders',
      undefined,
    ],
    [
      'no enchantment at all',
      { kind: 'enchants', ...ADVICE },
      {
        value: 0,
        done: 0,
        possible: 11,
        slots: [0, 1, 4, 6, 7, 8, 9, 14, 15, 16, 17],
        optionalSlots: [2],
      },
      '0 of 11 items. Missing: head, neck, chest, legs, feet, wrists, hands, back, main hand, off hand and ranged weapon. Also possible: shoulders',
      undefined,
    ],
  ])('tells the result and the goal of %s', (_, check, values, result, goal) => {
    expect(describeResult(check, values)).toMatchObject({ result, goal });
  });

  it('names each spell once, although a player used several ranks of it', () => {
    const spells = ['Replenish Mana', 'Healing Potion', 'Replenish Mana'].map((name, index) => {
      return { id: 901 + index, name, school: 1 };
    });
    const potions = describeResult({ kind: 'potions', ...ADVICE }, { done: 4, spells });
    expect(potions.result).toBe('4 used: Replenish Mana and Healing Potion');
    const elixirs = describeResult({ kind: 'elixirs', ...ADVICE }, { value: 1, spells });
    expect(elixirs.result).toBe('Replenish Mana and Healing Potion');
  });

  it('has the name of the spell as its title, in the language of the log if it has the spell', () => {
    const spell = { id: 116, name: 'Frostblitz', school: 16 };
    expect(describeResult(USE, {}, { spell })).toMatchObject({
      title: 'Frostblitz',
      measure: 'Uses',
    });
    expect(describeResult(UPTIME, {})).toMatchObject({ title: 'Frostbolt', measure: 'Uptime' });
  });

  it.each<[string, Check]>([
    ['Time spent attacking', { kind: 'attacking', ...ADVICE }],
    ['Time spent shooting', { kind: 'attacking', isShooting: true, ...ADVICE }],
    ['Lost rage', { kind: 'loss', resource: 'rage', ...ADVICE }],
    ['Lost mana', { kind: 'loss', resource: 'mana', ...ADVICE }],
    ['Stopped casts', { kind: 'stoppedCasts', ...ADVICE }],
    ['Flask', { kind: 'flask', ...ADVICE }],
    ['Elixirs', { kind: 'elixirs', ...ADVICE }],
  ])('has the title "%s" for what is not about a spell', (title, check) => {
    expect(describeResult(check, {}).title).toBe(title);
    expect(describeResult(check, {}).measure).toBeUndefined();
  });

  it('has no goal for what it only informs about', () => {
    const result = describeResult({ ...USE, isInfo: true }, { done: 5, possible: 11 });
    expect(result).toMatchObject({ result: '5 of 11 possible uses', goal: undefined });
  });
});
