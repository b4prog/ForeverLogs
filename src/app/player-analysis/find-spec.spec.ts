import { aura, cast, combatantInfo, MAGE, unit, WARLOCK } from '../combat-log/testing/invented-log';
import { findPoints, findSpec } from './find-spec';
import { after, inventRaid } from './testing/invented-raid';

const [mage, warlock] = [unit(MAGE), unit(WARLOCK)];
/** What the log has for the class. */
const [MAGES, DRUIDS, PALADINS, PRIESTS] = [1482, 1484, 1486, 1487];
const [CAT_FORM, BEAR_FORM] = [768, 9634];
/** A node in the tree of each of these specializations. */
const [FIRE, FROST, FERAL] = [105781, 105762, 104938];
/** Both trees have the same name. */
const [HOLY_PALADIN, HOLY_PRIEST] = [105320, 105851];

describe('findSpec', () => {
  /** Finds the tree and the role of a player with these talents. */
  function find(specializationId: number, nodes: Record<number, number>, ...events: string[]) {
    const talents = Object.entries(nodes).map(([node, rank]) => [Number(node), rank] as const);
    const info = after(0, combatantInfo(MAGE, specializationId, [], MAGE, { talents }));
    const spec = findSpec(inventRaid([info, ...events]), MAGE);
    return spec && `${spec.tree} ${spec.playerClass}, ${spec.role}`;
  }

  it('takes the tree with the most points', () => {
    expect(find(MAGES, { [FIRE]: 2, [FROST]: 5 })).toBe('Frost Mage, damage');
    expect(find(MAGES, { [FIRE]: 5, [FROST]: 2 })).toBe('Fire Mage, damage');
  });

  it('does not confuse the trees of two classes', () => {
    expect(find(PALADINS, { [HOLY_PALADIN]: 5 })).toBe('Holy Paladin, healer');
    expect(find(PRIESTS, { [HOLY_PRIEST]: 5 })).toBe('Holy Priest, healer');
  });

  it('takes the role whose form lasted longer', () => {
    const change = (second: number, form: number, change = 'APPLIED') =>
      after(second, aura(change, mage, mage, form));
    const asBear = [change(0, BEAR_FORM), change(40, BEAR_FORM, 'REMOVED'), change(41, CAT_FORM)];
    const asCat = [change(0, BEAR_FORM), change(20, BEAR_FORM, 'REMOVED'), change(21, CAT_FORM)];
    expect(find(DRUIDS, { [FERAL]: 5 }, ...asBear)).toBe('Feral Druid, tank');
    expect(find(DRUIDS, { [FERAL]: 5 }, ...asCat)).toBe('Feral Druid, damage');
    expect(find(DRUIDS, { [FERAL]: 5 })).toBe('Feral Druid, damage');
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
