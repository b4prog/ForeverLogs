import {
  aura,
  BOSS,
  cast,
  combatantInfo,
  MAGE,
  melee,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { findPoints, findSpec } from './find-spec';
import { after, inventRaid } from './testing/invented-raid';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
/** What the log has for the class. */
const [MAGES, DRUIDS, PALADINS, PRIESTS] = [1482, 1484, 1486, 1487];
const [CAT_FORM, BEAR_FORM] = [768, 9634];
/** A node in the tree of each of these specializations. */
const [FIRE, FROST, FERAL] = [105781, 105762, 104938];
/** Both trees have the same name. */
const [HOLY_PALADIN, HOLY_PRIEST] = [105320, 105851];

describe('findSpec', () => {
  /** Finds the tree and the role of a player with these talents. Somebody hits the boss this often, every 5 seconds. */
  function find(
    specializationId: number,
    nodes: Record<number, number>,
    events: readonly string[] = [],
    hits = 13,
  ) {
    const talents = Object.entries(nodes).map(([node, rank]) => [Number(node), rank] as const);
    const info = after(0, combatantInfo(MAGE, specializationId, [], MAGE, { talents }));
    const fighting = Array.from({ length: hits }, (_, index) =>
      after(5 * index, melee(warlock, boss)),
    );
    const spec = findSpec(inventRaid([info, ...events], { fighting }), MAGE);
    return spec && `${spec.tree} ${spec.playerClass}, ${spec.role}`;
  }

  /** The player changes to Cat Form after some time as a bear. */
  function changeForm(second: number): string[] {
    return [
      after(0, aura('APPLIED', mage, mage, BEAR_FORM)),
      after(second, aura('REMOVED', mage, mage, BEAR_FORM)),
      after(second + 1, aura('APPLIED', mage, mage, CAT_FORM)),
    ];
  }

  it('takes the tree with the most points', () => {
    expect(find(MAGES, { [FIRE]: 2, [FROST]: 5 })).toBe('Frost Mage, damage');
    expect(find(MAGES, { [FIRE]: 5, [FROST]: 2 })).toBe('Fire Mage, damage');
  });

  it('does not confuse the trees of two classes', () => {
    expect(find(PALADINS, { [HOLY_PALADIN]: 5 })).toBe('Holy Paladin, healer');
    expect(find(PRIESTS, { [HOLY_PRIEST]: 5 })).toBe('Holy Priest, healer');
  });

  it('takes the role in whose form the player fought longer', () => {
    expect(find(DRUIDS, { [FERAL]: 5 }, changeForm(40))).toBe('Feral Druid, tank');
    expect(find(DRUIDS, { [FERAL]: 5 }, changeForm(20))).toBe('Feral Druid, damage');
    expect(find(DRUIDS, { [FERAL]: 5 })).toBe('Feral Druid, damage');
  });

  it('does not count the form that a player has without an enemy', () => {
    expect(find(DRUIDS, { [FERAL]: 5 }, changeForm(20), 5)).toBe('Feral Druid, tank');
    // Nobody ever hit an enemy next to them here.
    expect(find(DRUIDS, { [FERAL]: 5 }, changeForm(40), 0)).toBe('Feral Druid, tank');
    expect(find(DRUIDS, { [FERAL]: 5 }, changeForm(20), 0)).toBe('Feral Druid, damage');
  });

  it('knows nothing without the talents or the class', () => {
    expect(find(MAGES, {})).toBeUndefined();
    expect(find(1483, { [FROST]: 5 })).toBeUndefined();
    const raid = inventRaid([after(1, cast(mage)), after(1, cast(warlock))]);
    expect(findSpec(raid, MAGE)).toBeUndefined();
    expect(findPoints(raid, MAGE)).toEqual([]);
    expect(findSpec(raid, 'Player-5001-00000000')).toBeUndefined();
  });
});
