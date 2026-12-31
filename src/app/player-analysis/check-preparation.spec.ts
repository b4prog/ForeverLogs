import {
  aura,
  cast,
  combatantInfo,
  death,
  MAGE,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import type { Check, CheckKind } from './check';
import { ELIXIRS, FLASKS, POTIONS, WELL_FED } from './consumables';
import { after, inventRaid, runCheck } from './testing/invented-raid';

const [mage, warlock] = [unit(MAGE), unit(WARLOCK)];
const [flask = 0] = FLASKS.keys();
const [elixir = 0, otherElixir = 0] = ELIXIRS.keys();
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
  /** When a player dies, the log has the end of every elixir. */
  const dies = after(40, death(mage));

  /** The player starts to have the effect of this drink. */
  function drink(spell: number, second = 0): string {
    return after(second, aura('APPLIED', mage, mage, spell));
  }

  /** The log lists these at the pull. */
  function list(...spells: number[]): string {
    return after(0, combatantInfo(MAGE, 1482, spells));
  }

  function find(...events: string[]) {
    const finding = check('flask')(...events);
    return [finding?.rating, ...(finding?.spells ?? []).map(({ id }) => id)];
  }

  it('is content with a flask or with two elixirs', () => {
    expect(find(drink(elixir), drink(flask))).toEqual(['good', flask, elixir]);
    const both = [drink(elixir), drink(10157), drink(otherElixir)];
    expect(find(...both)).toEqual(['good', elixir, otherElixir]);
    expect(find(drink(elixir), dies)).toEqual(['fair', elixir]);
    expect(find(drink(10157), dies)).toEqual(['poor']);
  });

  it('also knows those that the log only lists at the pull, by their English names', () => {
    expect(find(list(10157, flask))).toEqual(['good', flask]);
    expect(find(list(elixir, otherElixir))).toEqual(['good', elixir, otherElixir]);
    const [name, listed] = [ELIXIRS.get(elixir), check('flask')(list(elixir), drink(flask))];
    // The log names this flask like any other aura of the tests.
    expect(listed?.spells?.map((spell) => spell.name)).toEqual(['Arcane Intellect', name]);
  });

  it('counts an elixir once, although the log lists it and the player drank it again', () => {
    const again = [drink(elixir, 2), after(20, aura('REMOVED', mage, mage, elixir))];
    expect(find(list(elixir, elixir), ...again, drink(elixir, 30), dies)).toEqual(['fair', elixir]);
  });

  it('only counts what the player drank up to five seconds after the pull', () => {
    expect(find(drink(flask, 5))).toEqual(['good', flask]);
    expect(find(drink(flask, 5.1), dies)).toEqual(['poor']);
    // The player had this one from before the pull.
    const end = after(30, aura('REMOVED', mage, mage, flask));
    expect(find(end)).toEqual(['good', flask]);
  });

  it('does not rate somebody who did not die, because the log can miss some', () => {
    expect(check('flask')()).toMatchObject({ value: 0, isUncertain: true, rating: undefined });
    expect(check('flask')(list(elixir))).toMatchObject({ value: 0.5, rating: undefined });
    expect(check('flask')(list(elixir), after(40, death(warlock)))?.rating).toBeUndefined();
    expect(check('flask')(dies)).toMatchObject({ value: 0, isUncertain: false, rating: 'poor' });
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
