import { aura, cast, combatantInfo, MAGE, unit, WARLOCK } from '../combat-log/testing/invented-log';
import type { Check, CheckKind } from './check';
import { ELIXIRS, FLASKS, FOODS, POTIONS, WELL_FED } from './consumables';
import { after, inventRaid, runCheck } from './testing/invented-raid';

const [mage, warlock] = [unit(MAGE), unit(WARLOCK)];
const [flask = 0] = FLASKS.keys();
const [elixir = 0, otherElixir = 0] = ELIXIRS.keys();
const [potion = 0, otherPotion = 0] = POTIONS;

function check(kind: Extract<CheckKind, 'food' | 'flask' | 'elixirs' | 'potions' | 'enchants'>) {
  const preparation: Check = { kind, advice: 'Prepare.' };
  return (...events: string[]) =>
    runCheck(preparation, inventRaid([after(1, cast(mage)), ...events]));
}

/** The player starts to have the effect of this drink. */
function drink(spell: number, second = 0): string {
  return after(second, aura('APPLIED', mage, mage, spell));
}

/** The log lists the effects that the player had at the pull. */
function list(...spells: number[]): string {
  return after(0, combatantInfo(MAGE, 1482, spells));
}

describe('checkFood', () => {
  it('knows who ate before the pull', () => {
    expect(check('food')(list(10157, WELL_FED))).toMatchObject({ value: 1, rating: 'good' });
    expect(check('food')(list(10157))).toMatchObject({ value: 0, rating: 'poor' });
  });

  it.each([...FOODS])('counts the effect %i (%s), whether or not the log lists it', (spell) => {
    expect(check('food')(list(spell))).toMatchObject({ value: 1 });
    const end = after(20, aura('REMOVED', mage, mage, spell));
    expect(check('food')(list(), end)).toMatchObject({ value: 1 });
  });

  it('does not tell which food it was', () => {
    expect(check('food')(list(WELL_FED))?.spells).toBeUndefined();
  });

  it('has nothing to tell if the log does not have what the player had at the pull', () => {
    expect(check('food')(after(0, combatantInfo(WARLOCK, 1490, [WELL_FED])))).toBeUndefined();
  });
});

describe('checkFlask', () => {
  it('is only content with a flask, however many elixirs there are', () => {
    const elixirs = [list(), drink(elixir), drink(10157), drink(otherElixir)];
    expect(check('flask')(...elixirs)).toMatchObject({ value: 0, rating: 'fair', spells: [] });
    const finding = check('flask')(...elixirs, drink(flask));
    expect(finding).toMatchObject({ value: 1, rating: 'good', spells: [{ id: flask }] });
  });
});

describe('checkElixirs', () => {
  it('finds every elixir, also of a player who has a flask', () => {
    const finding = check('elixirs')(list(otherElixir), drink(flask), drink(elixir));
    expect(finding?.spells?.map(({ id }) => id)).toEqual([elixir, otherElixir]);
    expect(check('elixirs')(list(), drink(flask))).toMatchObject({ value: 0, spells: [] });
  });
});

describe.each([
  ['flask', FLASKS, flask],
  ['elixirs', ELIXIRS, elixir],
] as const)('the check of what a player drank (%s)', (kind, drinks, spell) => {
  function find(...events: string[]) {
    return check(kind)(...events)?.spells?.map(({ id }) => id);
  }

  it('also knows what the log only lists at the pull, by its English name', () => {
    const listed = check(kind)(list(10157, spell));
    expect(listed?.spells).toEqual([{ id: spell, name: drinks.get(spell) }]);
    const seen = check(kind)(list(spell), drink(spell));
    // The log of the tests has the same name for every aura.
    expect(seen?.spells?.map(({ name }) => name)).toEqual(['Arcane Intellect']);
  });

  it('has it once, although the log lists it and the player drank it again', () => {
    const end = after(20, aura('REMOVED', mage, mage, spell));
    expect(find(list(spell, spell), drink(spell, 2), end, drink(spell, 30))).toEqual([spell]);
  });

  it('only has what the player drank up to five seconds after the pull', () => {
    expect(find(list(), drink(spell, 5))).toEqual([spell]);
    expect(find(list(), drink(spell, 5.1))).toEqual([]);
    // The player had this one from before the pull.
    expect(find(after(30, aura('REMOVED', mage, mage, spell)))).toEqual([spell]);
  });

  it('has nothing to tell if the log does not have what the player had at the pull', () => {
    expect(check(kind)(after(0, combatantInfo(WARLOCK, 1490, [spell])))).toBeUndefined();
    expect(find(drink(spell))).toEqual([spell]);
  });
});

describe('checkPotions', () => {
  function use(second: number, source: string, spell: number): string {
    return after(second, cast(source, {}, { spell: `${spell.toString()},"Potion",1` }));
  }

  it('lists the potions of the player', () => {
    const events = [
      ...[use(10, mage, potion), use(40, mage, potion), use(50, mage, otherPotion)],
      use(20, warlock, potion),
    ];
    const finding = check('potions')(...events);
    expect(finding).toMatchObject({ done: 3, rating: 'good' });
    expect(finding?.moments?.map(({ time }) => time / 1000)).toEqual([10, 40, 50]);
    expect(finding?.spells?.map(({ id }) => id)).toEqual([potion, otherPotion]);
  });

  it('also counts one from before the pull whose effect was still there', () => {
    const before = after(20, aura('REMOVED', mage, mage, potion));
    const finding = check('potions')(before);
    expect(finding).toMatchObject({ done: 1, rating: 'good', moments: [{ time: 0 }] });
    const both = check('potions')(before, use(30, mage, potion));
    expect(both?.moments?.map(({ time }) => time / 1000)).toEqual([0, 30]);
  });

  it('counts one from the fight once, although it also has an effect', () => {
    const finding = check('potions')(use(10, mage, potion), drink(potion, 10));
    expect(finding).toMatchObject({ done: 1, moments: [{ time: 10_000 }] });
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

  it('finds the items without an enchantment that should have one', () => {
    const finding = find([901, 60, 7], [902, 60], [903, 60], [904, 1], [905, 60, 0, 8], [906, 60]);
    expect(finding).toMatchObject({ done: 1, possible: 3, slots: [1, 4], rating: 'poor' });
  });

  it.each([
    ['everybody', 1482, []],
    ['a hunter, who also shoots', 1485, [17]],
  ])('knows all slots that count for %s', (_, specializationId, more) => {
    const gear = Array.from({ length: 19 }, (_, slot) => [901 + slot, 60]);
    const info = combatantInfo(MAGE, specializationId, [], MAGE, { gear });
    const slots = [0, 1, 4, 6, 7, 8, 9, 14, 15, 16, ...more];
    expect(check('enchants')(after(0, info))).toMatchObject({
      done: 0,
      possible: slots.length,
      slots,
      optionalSlots: [2],
    });
  });

  it('names the shoulders, but does not count them', () => {
    const wear = (...shoulders: number[]) => find([901, 60, 7], [], shoulders);
    const all = { value: 1, possible: 1, slots: [], rating: 'good' };
    expect(wear(903, 60)).toMatchObject({ ...all, optionalSlots: [2] });
    expect(wear(903, 60, 2488)).toMatchObject({ ...all, optionalSlots: [] });
    expect(wear()).toMatchObject({ ...all, optionalSlots: [] });
  });

  it('does not count an empty slot', () => {
    expect(find([901, 60, 7], [])).toMatchObject({ value: 1, possible: 1, slots: [] });
    expect(find()).toBeUndefined();
  });
});
