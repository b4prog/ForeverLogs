import { countPoints } from '../player-analysis/talent-trees';
import type { Defense } from './defense';
import { DEFENSE_INDEX, DEFENSES, indexDefenses } from './defenses';
import { describeEffects } from './describe-defense';

/** What the log can have for a defense. */
const LOGGED = ['casts', 'auras', 'heals'] as const;
const ID_FIELDS = [...LOGGED, 'triggers', 'items', 'sets', 'enchantments'] as const;

/** Names the defenses that break a rule. So a test that fails tells which entries to correct. */
function findBroken(isBroken: (defense: Defense) => boolean): string[] {
  return DEFENSES.filter(isBroken).map(({ key }) => key);
}

describe('DEFENSES', () => {
  it('has each key once, and it only has small letters and hyphens', () => {
    expect(new Set(DEFENSES.map(({ key }) => key)).size).toBe(DEFENSES.length);
    expect(findBroken(({ key }) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key))).toEqual([]);
  });

  it.each(LOGGED)('has each of its %s in a single defense', (field) => {
    const ids = DEFENSES.flatMap((defense) => defense[field] ?? []);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
  });

  it.each(ID_FIELDS)('only has valid IDs for its %s', (field) => {
    const isValid = (ids: readonly number[] | undefined) =>
      ids === undefined ||
      (ids.length > 0 &&
        new Set(ids).size === ids.length &&
        ids.every((id) => Number.isInteger(id) && id > 0));
    expect(findBroken((defense) => !isValid(defense[field]))).toEqual([]);
  });

  it('has something to find each defense by', () => {
    expect(findBroken((defense) => ID_FIELDS.every((field) => !defense[field]))).toEqual([]);
  });

  it('tells for what the log never shows that a cast is all there is', () => {
    expect(
      findBroken(({ isHidden, auras, casts }) => isHidden === true && !(auras && casts)),
    ).toEqual([]);
  });

  it('has items for what comes from an item, and the like for sets and enchantments', () => {
    expect(findBroken(({ origin, items }) => origin === 'item' && !items)).toEqual([]);
    expect(
      findBroken(({ origin, enchantments }) => origin === 'enchantment' && !enchantments),
    ).toEqual([]);
    expect(findBroken(({ origin, sets }) => sets !== undefined && origin !== 'set')).toEqual([]);
  });

  it('only has numbers that make sense', () => {
    const isPositive = (value?: number) => value === undefined || value > 0;
    expect(
      findBroken(
        ({ seconds, cooldown, charges, effects }) =>
          ![seconds, cooldown, charges].every(isPositive) ||
          effects.length === 0 ||
          !effects.every(({ percent, points }) => isPositive(percent) && isPositive(points)),
      ),
    ).toEqual([]);
  });

  it('has the talents of the own class', () => {
    const broken = findBroken(({ origin, talent }) => {
      if (talent === undefined) {
        return false;
      }
      const isClass = /^[A-Z]/.test(origin);
      const trees = isClass
        ? countPoints(origin as Parameters<typeof countPoints>[0], [{ nodeId: talent, rank: 1 }])
        : [];
      return trees.every(({ points }) => points === 0);
    });
    expect(broken).toEqual([]);
  });

  it('has a text for everything that it does, and a full sentence for each doubt', () => {
    expect(findBroken((defense) => describeEffects(defense).trim() === '')).toEqual([]);
    expect(findBroken(({ doubt = 'Fine.' }) => !/^[A-Z].*\.$/.test(doubt))).toEqual([]);
  });

  it('only has other names for spells that do not have the name of the defense', () => {
    expect(
      findBroken(
        ({ name, spellNames }) =>
          spellNames !== undefined && (spellNames.length === 0 || spellNames.includes(name)),
      ),
    ).toEqual([]);
  });
});

describe('indexDefenses', () => {
  const SHIELD: Defense = {
    key: 'shield',
    name: 'Shield of Bark',
    origin: 'Druid',
    scope: 'self',
    activation: 'cooldown',
    effects: [{ kind: 'absorb' }],
    casts: [1],
    auras: [2, 3],
    heals: [4],
  };

  it('finds a defense by each of its IDs', () => {
    const { casts, auras, heals } = indexDefenses([SHIELD]);
    expect([...casts.keys()]).toEqual([1]);
    expect([...auras.keys()]).toEqual([2, 3]);
    expect(heals.get(4)).toBe(SHIELD);
  });

  it('has the whole catalog', () => {
    expect(new Set(DEFENSE_INDEX.auras.values()).size).toBe(
      DEFENSES.filter(({ auras }) => auras).length,
    );
  });
});
