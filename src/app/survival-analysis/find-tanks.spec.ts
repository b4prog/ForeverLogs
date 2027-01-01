import {
  BOSS,
  combatantInfo,
  MAGE,
  meleeLanded,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import { findTanks } from './find-tanks';
import { recordSurvival } from './testing/invented-survival';

describe('findTanks', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  /** The tanks of a try in which the boss hit these players this often. */
  function find(blows: Readonly<Record<string, number>>) {
    const lines = Object.entries(blows).flatMap(([target, count]) =>
      Array.from({ length: count }, (_, index) => after(1 + index, meleeLanded(boss, target))),
    );
    return findTanks(
      recordSurvival([
        after(0, combatantInfo(MAGE, 1482)),
        after(0, combatantInfo(WARLOCK, 1490)),
        ...lines,
      ]).record,
    );
  }

  it('finds who got a good part of the blows, with the most blows first', () => {
    expect(find({ [mage]: 12, [warlock]: 30 })).toEqual([WARLOCK, MAGE]);
  });

  it('does not take somebody for a tank who only got a few', () => {
    expect(find({ [mage]: 11, [warlock]: 50 })).toEqual([WARLOCK]);
    expect(find({ [mage]: 9 })).toEqual([]);
  });
});
