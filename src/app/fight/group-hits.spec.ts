import type { Player } from '../combat-log/fight';
import type { Hit } from '../combat-log/hit';
import type { Spell, Unit } from '../combat-log/log-event';
import { BOSS, IMP, MAGE, OTHER_BOSS, WARLOCK, WOLF } from '../combat-log/testing/invented-log';
import { NO_SPELL } from '../spell-icon/no-spell';
import { addGroups, groupHits, type Grouping } from './group-hits';

/** The fight lists this player without a name. */
const NAMELESS = 'Player-5001-0B0B0B0B';

describe('groupHits', () => {
  const players = new Map<string, Player>([
    [MAGE, { guid: MAGE, name: 'Ilvara-Dawnwhisper-Normal-EU', playerClass: 'Mage' }],
    [WARLOCK, { guid: WARLOCK, name: 'Morthan-Duskweaver-Normal-EU', playerClass: 'Warlock' }],
    [NAMELESS, { guid: NAMELESS, playerClass: 'Rogue' }],
  ]);
  const imp = unit(IMP, 'Imp');

  function unit(guid: string, name: string): Unit {
    return { guid, name, flags: 0, raidFlags: 0 };
  }

  function spell(id: number, name: string): Spell {
    return { id, name, school: 16 };
  }

  function hit(changes: Partial<Hit>): Hit {
    return { time: 0, player: MAGE, amount: 100, absorbed: 0, critical: false, ...changes };
  }

  /** Names each group, with what else tells it apart, its amount and its hits. */
  function group(grouping: Grouping, ...hits: Hit[]) {
    return groupHits(hits, grouping, players).map(({ name, detail, amount, hits }) => [
      detail ? `${name} (${detail})` : name,
      amount,
      hits,
    ]);
  }

  it('adds up the hits of each player, with those of their pets', () => {
    const hits = [
      hit({}),
      hit({ player: WARLOCK, amount: 30 }),
      hit({ player: WARLOCK, amount: 20, pet: imp }),
      hit({ amount: 50 }),
    ];
    expect(group('player', ...hits)).toEqual([
      ['Ilvara Dawnwhisper (Mage)', 150, 2],
      ['Morthan Duskweaver (Warlock)', 50, 2],
    ]);
    expect(groupHits(hits, 'player', players)).toMatchObject([
      { id: MAGE, playerClass: 'Mage' },
      { id: WARLOCK, playerClass: 'Warlock' },
    ]);
  });

  it('keeps the hits of a pet whose owner is unknown', () => {
    expect(group('player', hit({ player: undefined, pet: imp }))).toEqual([
      ['Unknown player', 100, 1],
    ]);
  });

  it('gives an ability the icon of its first spell, and none to anything else', () => {
    const hits = [
      hit({ spell: spell(1680, 'Whirlwind') }),
      hit({ spell: spell(462891, 'Whirlwind') }),
      hit({}),
    ];
    const list = (grouping: Grouping) =>
      groupHits(hits, grouping, players).map(({ spellId }) => spellId);
    expect(list('ability')).toEqual([1680, NO_SPELL]);
    expect(list('player')).toEqual([undefined]);
  });

  it('puts the spells with the same name together, but not those of a pet', () => {
    const hits = [
      hit({ spell: spell(1680, 'Whirlwind') }),
      hit({ spell: spell(462891, 'Whirlwind') }),
      hit({}),
      hit({ spell: spell(1680, 'Whirlwind'), pet: imp }),
      hit({ pet: imp }),
      hit({ environment: 'Falling' }),
    ];
    expect(group('ability', ...hits)).toEqual([
      ['Whirlwind', 200, 2],
      ['Melee', 100, 1],
      ['Whirlwind (Imp)', 100, 1],
      ['Melee (Imp)', 100, 1],
      ['Falling', 100, 1],
    ]);
  });

  it.each(['target', 'source'] as const)('names each kind of %s', (side) => {
    const guard = 'Creature-0-5001-3052-41-250009-0000AAAA01';
    const units = [
      unit(guard, 'Guard'),
      unit(OTHER_BOSS, 'Ice Queen'),
      unit(guard.replace('01', '02'), 'Guard'),
      unit(MAGE, 'Ilvara-Dawnwhisper-Normal-EU'),
      unit(WARLOCK, 'Morthan-Duskweaver-Normal-EU'),
      unit(WOLF, 'Greyfang'),
      undefined,
    ];
    expect(group(side, ...units.map((found) => hit({ [side]: found })))).toEqual([
      ['Guard', 200, 2],
      ['Ice Queen', 100, 1],
      ['Ilvara Dawnwhisper (Mage)', 100, 1],
      ['Morthan Duskweaver (Warlock)', 100, 1],
      ['Greyfang (Pet)', 100, 1],
      ['Unknown', 100, 1],
    ]);
  });

  it.each(['target', 'source'] as const)(
    'takes the name of a %s from the hit if needed',
    (side) => {
      const units = [
        unit(NAMELESS, 'Tessaly-Mirefen-Normal-EU'),
        unit('Player-5001-0C0C0C0C', 'Orrick-Stonemantle-Normal-EU'),
      ];
      const hits = units.map((found) => hit({ [side]: found }));
      expect(group(side, ...hits)).toEqual([
        ['Tessaly Mirefen (Rogue)', 100, 1],
        ['Orrick Stonemantle', 100, 1],
      ]);
      expect(groupHits(hits, side, players).map(({ id }) => id)).toEqual(
        units.map(({ guid }) => guid),
      );
    },
  );

  it('tells the environment from a source that the log does not name', () => {
    const hits = [hit({ environment: 'Falling' }), hit({ environment: 'Lava' }), hit({})];
    expect(group('source', ...hits)).toEqual([
      ['Environment', 200, 2],
      ['Unknown', 100, 1],
    ]);
  });

  it('adds up everything about the hits, and then about the groups', () => {
    const groups = groupHits(
      [
        hit({ target: unit(BOSS, 'Frost Warden'), absorbed: 40, critical: true }),
        hit({ blocked: 5, resisted: 7 }),
        hit({ blocked: 1, resisted: 2, overhealing: 30 }),
        hit({ player: WARLOCK, amount: 0, overhealing: 300, isLeftover: true }),
      ],
      'player',
      players,
    );
    const mage = {
      hits: 3,
      criticalHits: 1,
      amount: 300,
      absorbed: 40,
      blocked: 6,
      resisted: 9,
      overhealing: 30,
    };
    expect(groups).toMatchObject([mage, { hits: 0, amount: 0, overhealing: 300 }]);
    expect(addGroups('Total', groups)).toEqual({
      id: '',
      name: 'Total',
      ...mage,
      overhealing: 330,
    });
    expect(groups).toMatchObject([mage, { hits: 0, amount: 0, overhealing: 300 }]);
  });
});
