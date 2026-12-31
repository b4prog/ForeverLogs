import { aura, cast, combatantInfo, MAGE, unit, WARLOCK } from '../combat-log/testing/invented-log';
import type { Check, CheckKind } from './check';
import { ELIXIRS, FLASKS, POTIONS, WELL_FED } from './consumables';
import { after, inventRaid, runCheck } from './testing/invented-raid';

const [mage, warlock] = [unit(MAGE), unit(WARLOCK)];
const [flask = 0] = FLASKS;
const [elixir = 0, otherElixir = 0] = ELIXIRS;
const [potion = 0, otherPotion = 0] = POTIONS;

function check(kind: Extract<CheckKind, 'food' | 'flask' | 'potions' | 'enchants'>) {
  const preparation: Check = { kind, advice: 'Prepare.' };
  return (...events: string[]) =>
    runCheck(preparation, inventRaid([after(1, cast(mage)), ...events]));
}

describe('checkFood', () => {
  it('knows who ate before the pull', () => {
    const info = (...auras: number[]) => after(0, combatantInfo(MAGE, 1482, auras));
    expect(check('food')(info(10157, WELL_FED))).toMatchObject({ value: 1, rating: 'good' });
    expect(check('food')(info(10157))).toMatchObject({ value: 0, rating: 'poor' });
  });

  it('has nothing to tell if the log does not have what the player had at the pull', () => {
    expect(check('food')(after(0, combatantInfo(WARLOCK, 1490, [WELL_FED])))).toBeUndefined();
  });
});

describe('checkFlask', () => {
  function find(...spells: number[]) {
    const events = spells.map((spell) => after(0, aura('APPLIED', mage, mage, spell)));
    const finding = check('flask')(...events);
    return [finding?.rating, ...(finding?.spells ?? []).map(({ id }) => id)];
  }

  it('is content with a flask or with two elixirs', () => {
    expect(find(elixir, flask)).toEqual(['good', flask, elixir]);
    expect(find(elixir, 10157, otherElixir)).toEqual(['good', elixir, otherElixir]);
    expect(find(elixir)).toEqual(['fair', elixir]);
    expect(find(10157)).toEqual(['poor']);
  });

  it('counts an elixir once, however often the player drank it', () => {
    const drink = [
      after(0, aura('APPLIED', mage, mage, elixir)),
      after(20, aura('REMOVED', mage, mage, elixir)),
      after(30, aura('APPLIED', mage, mage, elixir)),
    ];
    expect(check('flask')(...drink)).toMatchObject({ value: 0.5 });
    expect(check('flask')(...drink)?.spells).toHaveLength(1);
  });
});

describe('checkPotions', () => {
  function drink(second: number, source: string, spell: number): string {
    return after(second, cast(source, {}, { spell: `${spell.toString()},"Potion",1` }));
  }

  it('lists the potions of the player', () => {
    const events = [
      ...[drink(10, mage, potion), drink(40, mage, potion), drink(50, mage, otherPotion)],
      drink(20, warlock, potion),
    ];
    const finding = check('potions')(...events);
    expect(finding).toMatchObject({ done: 3, rating: 'good' });
    expect(finding?.moments?.map(({ time }) => time / 1000)).toEqual([10, 40, 50]);
    expect(finding?.spells?.map(({ id }) => id)).toEqual([potion, otherPotion]);
  });

  it('only finds it fair if there is none', () => {
    expect(check('potions')()).toMatchObject({ done: 0, moments: [], rating: 'fair' });
  });
});

describe('checkEnchants', () => {
  /** The first items: the head, the neck, the shoulders, the shirt, the chest and the waist. */
  function find(...gear: number[][]) {
    return check('enchants')(after(0, combatantInfo(MAGE, 1482, [], MAGE, { gear })));
  }

  it('finds the items without an enchantment that nearly everybody can enchant', () => {
    const finding = find([901, 60, 7], [902, 60], [903, 60], [904, 1], [905, 60, 0, 8], [906, 60]);
    expect(finding).toMatchObject({ done: 1, possible: 3, slots: [1, 4], rating: 'poor' });
  });

  it('does not count an empty slot', () => {
    expect(find([901, 60, 7], [])).toMatchObject({ value: 1, possible: 1, slots: [] });
    expect(find()).toBeUndefined();
  });
});
