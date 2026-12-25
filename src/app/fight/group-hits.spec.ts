import type { Player } from '../combat-log/fight';
import type { Hit } from '../combat-log/find-damage';
import type { Spell, Unit } from '../combat-log/log-event';
import { BOSS, IMP, MAGE, OTHER_BOSS, WARLOCK } from '../combat-log/testing/invented-log';
import { addGroups, groupHits, type Grouping } from './group-hits';

describe('groupHits', () => {
  const players = new Map<string, Player>([
    [MAGE, { guid: MAGE, name: 'Ilvara-Dawnwhisper-Normal-EU', playerClass: 'Mage' }],
    [WARLOCK, { guid: WARLOCK, name: 'Morthan-Duskweaver-Normal-EU', playerClass: 'Warlock' }],
  ]);
  const imp = unit(IMP, 'Imp');

  function unit(guid: string, name: string): Unit {
    return { guid, name, flags: 0, raidFlags: 0 };
  }

  function spell(id: number, name: string): Spell {
    return { id, name, school: 16 };
  }

  function hit(changes: Partial<Hit>): Hit {
    const target = unit(BOSS, 'Frost Warden');
    return { time: 0, player: MAGE, target, amount: 100, critical: false, ...changes };
  }

  /** Names each group, with what it adds up to. */
  function group(grouping: Grouping, ...hits: Hit[]) {
    return groupHits(hits, grouping, players).map(({ name, pet, ...sums }) => [
      pet ? `${name} (${pet})` : name,
      sums.amount,
      sums.hits,
      sums.criticalHits,
    ]);
  }

  it('adds up the hits of each player, with those of their pets', () => {
    const hits = [
      hit({ critical: true }),
      hit({ player: WARLOCK, amount: 30 }),
      hit({ player: WARLOCK, amount: 20, pet: imp }),
      hit({ amount: 50 }),
    ];
    expect(group('player', ...hits)).toEqual([
      ['Ilvara Dawnwhisper', 150, 2, 1],
      ['Morthan Duskweaver', 50, 2, 0],
    ]);
    expect(groupHits(hits, 'player', players)).toMatchObject([
      { id: MAGE, playerClass: 'Mage' },
      { id: WARLOCK, playerClass: 'Warlock' },
    ]);
  });

  it('keeps the hits of a pet whose owner is unknown', () => {
    expect(group('player', hit({ player: undefined, pet: imp }))).toEqual([
      ['Unknown player', 100, 1, 0],
    ]);
  });

  it('puts the spells with the same name together, but not those of a pet', () => {
    const hits = [
      hit({ spell: spell(1680, 'Whirlwind') }),
      hit({ spell: spell(462891, 'Whirlwind') }),
      hit({}),
      hit({ spell: spell(1680, 'Whirlwind'), pet: imp }),
      hit({ pet: imp }),
    ];
    expect(group('ability', ...hits)).toEqual([
      ['Whirlwind', 200, 2, 0],
      ['Melee', 100, 1, 0],
      ['Whirlwind (Imp)', 100, 1, 0],
      ['Melee (Imp)', 100, 1, 0],
    ]);
  });

  it('puts the creatures of the same kind together', () => {
    const guard = 'Creature-0-5001-3052-41-250009-0000AAAA01';
    const hits = [
      hit({ target: unit(guard, 'Guard') }),
      hit({ target: unit(OTHER_BOSS, 'Ice Queen') }),
      hit({ target: unit(guard.replace('01', '02'), 'Guard') }),
    ];
    expect(group('target', ...hits)).toEqual([
      ['Guard', 200, 2, 0],
      ['Ice Queen', 100, 1, 0],
    ]);
  });

  it('adds up groups', () => {
    const groups = groupHits(
      [hit({ critical: true }), hit({ player: WARLOCK })],
      'player',
      players,
    );
    expect(addGroups('Total', groups)).toMatchObject({
      name: 'Total',
      amount: 200,
      hits: 2,
      criticalHits: 1,
    });
  });
});
