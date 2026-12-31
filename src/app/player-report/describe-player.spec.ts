import {
  aura,
  BOSS,
  cast,
  combatantInfo,
  heal,
  hit,
  MAGE,
  unit,
  WARLOCK,
  WOLF,
} from '../combat-log/testing/invented-log';
import type { Spec } from '../player-analysis/spec';
import { after, inventRaid } from '../player-analysis/testing/invented-raid';
import { describeSpec, groupByRole, listFacts } from './describe-player';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
/** What the log has for the class, and a node in a tree of that class. */
const [PRIESTS, HOLY] = [1487, 105851];
const [DRUIDS, FERAL, BEAR_FORM] = [1484, 104938, 9634];

const HEALER: Spec = {
  playerClass: 'Priest',
  tree: 'Holy',
  role: 'healer',
  isMelee: false,
  checks: [],
};

/** What the log has about a player at the pull. */
function info(guid: string, specializationId: number, node: number): string {
  return after(0, combatantInfo(guid, specializationId, [], guid, { talents: [[node, 5]] }));
}

describe('groupByRole', () => {
  /** Gives the name of each group with the GUIDs of its players. */
  function group(...events: string[]) {
    return groupByRole(inventRaid(events)).map(({ name, players }) => [
      name,
      ...players.map(({ guid }) => guid),
    ]);
  }

  it('puts the tanks first, and those whose talents are missing last', () => {
    const events = [info(MAGE, DRUIDS, FERAL), after(0, aura('APPLIED', mage, mage, BEAR_FORM))];
    expect(group(...events, info(WARLOCK, PRIESTS, HOLY))).toEqual([
      ['Tanks', MAGE],
      ['Healers', WARLOCK],
    ]);
    expect(group(...events)).toEqual([
      ['Tanks', MAGE],
      ['Others', WARLOCK],
    ]);
  });

  it('sorts the players of a group by name', () => {
    const events = [info(WARLOCK, PRIESTS, HOLY), info(MAGE, PRIESTS, HOLY), after(1, cast(mage))];
    expect(group(...events)).toEqual([['Healers', MAGE, WARLOCK]]);
  });
});

describe('describeSpec', () => {
  it('tells the talents and the role of a player', () => {
    expect(describeSpec(HEALER)).toBe('Holy Priest, Healer');
    expect(describeSpec({ ...HEALER, role: 'tank' })).toBe('Holy Priest, Tank');
    expect(describeSpec({ ...HEALER, role: 'damage' })).toBe('Holy Priest, Damage dealer');
  });

  it('only tells the class if the log does not have the talents', () => {
    expect(describeSpec(undefined, { guid: MAGE, playerClass: 'Mage' })).toBe('Mage');
    expect(describeSpec(undefined, { guid: MAGE })).toBe('Unknown class');
  });
});

describe('listFacts', () => {
  /** Joins each fact to a single text. */
  function list(events: string[], spec?: Spec) {
    const facts = listFacts(inventRaid(events), MAGE, spec);
    return facts.map(({ label, value }) => `${label}: ${value}`);
  }

  it('tells the damage with that of pets, or the healing of a healer', () => {
    const events = [
      after(1, hit(mage, boss, {}, { amount: 5000 })),
      after(2, cast(unit(WOLF, '0x1112'), { owner: MAGE })),
      after(3, hit(unit(WOLF, '0x1112'), boss, {}, { amount: 1000 })),
      after(4, hit(warlock, boss, {}, { amount: 9000 })),
      after(5, heal(mage, mage, { amount: 1200, overhealing: 0 })),
    ];
    expect(list(events)).toEqual(['Damage per second: 100']);
    expect(list(events, HEALER)).toEqual(['Healing per second: 20']);
  });

  it('tells the item level without the shirt and the tabard', () => {
    const empty: number[] = [];
    const gear = [
      ...[
        [901, 60],
        [902, 63],
        empty,
        [903, 1],
        [904, 63],
        ...Array.from({ length: 13 }, () => empty),
      ],
      [905, 1],
    ];
    const facts = list([after(0, combatantInfo(MAGE, 1482, [], MAGE, { gear }))]);
    expect(facts).toEqual(['Damage per second: 0', 'Average item level: 62.0']);
  });

  it('tells the trees that have a point', () => {
    const talents = [
      [105781, 3],
      [105762, 5],
      [105763, 2],
    ] as const;
    const facts = list([after(0, combatantInfo(MAGE, 1482, [], MAGE, { talents }))]);
    expect(facts).toEqual(['Damage per second: 0', 'Talent points: 3 Fire, 7 Frost']);
  });
});
