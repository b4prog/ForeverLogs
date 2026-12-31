import type { PlayerClass } from '../combat-log/fight';
import { findAbility, findGoal } from './analyze-player';
import type { Check, Duration } from './check';
import { COMMON_CHECKS } from './common-checks';
import { ELIXIRS, FLASKS, POTIONS } from './consumables';
import { KNOWN_SPECS } from './known-specs';
import type { Spec } from './spec';
import { countPoints } from './talent-trees';
import { listAbilities } from './testing/list-abilities';

const CLASSES: readonly PlayerClass[] = [
  ...(['Druid', 'Hunter', 'Mage', 'Paladin', 'Priest'] as const),
  ...(['Rogue', 'Shaman', 'Warlock', 'Warrior'] as const),
];

/** Finds every talent that a check depends on, by its node. */
function listTalents(check: Check): number[] {
  const durations: Duration[] = [
    ...('cooldown' in check ? [check.cooldown] : []),
    ...('duration' in check ? [check.duration] : []),
  ];
  const nodes = durations.flatMap(({ talents = [] }) => talents.map(({ node }) => node));
  return [check.needs, check.excludedBy, ...nodes].flatMap((node) => node ?? []);
}

describe('KNOWN_SPECS', () => {
  const SPECS = KNOWN_SPECS.map(
    (spec) => [`${spec.tree} ${spec.playerClass}, ${spec.role}`, spec] as [string, Spec],
  );

  it.each(CLASSES)('has every talent tree of a %s', (playerClass) => {
    const trees = countPoints(playerClass, []).map(({ tree }) => tree);
    const known = KNOWN_SPECS.filter((spec) => spec.playerClass === playerClass);
    expect(trees).toHaveLength(3);
    expect(new Set(known.map(({ tree }) => tree))).toEqual(new Set(trees));
  });

  it('can tell the roles of a tree apart', () => {
    const names = SPECS.map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
    const shared = KNOWN_SPECS.filter(({ playerClass, tree }) => {
      const others = KNOWN_SPECS.filter((spec) => spec.playerClass === playerClass);
      return others.filter((spec) => spec.tree === tree).length > 1;
    });
    expect(shared.filter(({ form }) => !form)).toEqual([]);
  });

  it.each(SPECS)('has enough to tell about a %s', (_, { checks }) => {
    expect(checks.length).toBeGreaterThanOrEqual(5);
    expect(checks.filter(({ isInfo }) => !isInfo).length).toBeGreaterThanOrEqual(3);
  });

  it.each(SPECS)('only has talents of the own class for a %s', (_, { playerClass, checks }) => {
    const talents = checks.flatMap(listTalents).map((nodeId) => ({ nodeId, rank: 1 }));
    const points = countPoints(playerClass, talents).reduce((sum, tree) => sum + tree.points, 0);
    expect(points).toBe(talents.length);
  });

  it.each(SPECS)('has each check only once for a %s', (_, { checks }) => {
    const names = checks.map((check) => {
      const isShooting = 'isShooting' in check;
      return [check.kind, findAbility(check)?.name, check.needs, isShooting].join();
    });
    expect(new Set(names).size).toBe(names.length);
  });

  it.each(SPECS)('has valid spells and goals for a %s', (_, { checks, form }) => {
    for (const { ids, name } of [...checks.flatMap(listAbilities), ...(form ? [form] : [])]) {
      expect(name).not.toBe('');
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.every((id) => Number.isInteger(id) && id > 0)).toBe(true);
    }
    for (const { good, fair } of checks.map(findGoal)) {
      expect(Math.min(good, fair)).toBeGreaterThanOrEqual(0);
      expect(Math.max(good, fair)).toBeLessThanOrEqual(1);
    }
  });

  it('has a single name for each spell, unless an ability tells that some have others', () => {
    const names = new Map<number, Set<string>>();
    const abilities = KNOWN_SPECS.flatMap(({ checks }) => checks.flatMap(listAbilities));
    for (const { name, ids } of abilities.filter(({ hasOtherNames }) => !hasOtherNames)) {
      ids.forEach((id) => names.set(id, (names.get(id) ?? new Set()).add(name)));
    }
    expect([...names].filter(([, { size }]) => size > 1)).toEqual([]);
  });

  it.each<[string, readonly Check[]]>([
    ...SPECS.map(([name, { checks }]) => [name, checks] as [string, readonly Check[]]),
    ['player of any class', COMMON_CHECKS],
  ])('gives advice in short sentences to a %s', (_, checks) => {
    for (const { advice } of checks) {
      expect(advice).toMatch(/^[A-Z].*\.$/);
      expect(advice.length).toBeLessThanOrEqual(160);
    }
  });
});

describe('consumables', () => {
  it('has each of them in a single list', () => {
    const ids = [...FLASKS.keys(), ...ELIXIRS.keys(), ...POTIONS];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has a name for each flask and each elixir', () => {
    const names = [...FLASKS.values(), ...ELIXIRS.values()];
    expect(names.filter((name) => !/^[A-Z][A-Za-z' ]+\??$/.test(name))).toEqual([]);
  });
});
