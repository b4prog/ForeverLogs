import {
  BOSS,
  cast,
  debuff,
  hit,
  MAGE,
  OTHER_BOSS,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import {
  auraOf,
  BARRIER,
  GUARD,
  STANCE,
  survive,
  WEAKNESS,
} from '../survival-analysis/testing/invented-survival';
import { groupEffects } from './group-effects';

describe('groupEffects', () => {
  const [mage, warlock, boss, other] = [unit(MAGE), unit(WARLOCK), unit(BOSS), unit(OTHER_BOSS)];

  it('puts all times of an effect into a row, whoever gave it', () => {
    const rows = groupEffects(
      survive(
        after(1, auraOf(GUARD, 'APPLIED', warlock, mage)),
        after(5, auraOf(GUARD, 'REMOVED', warlock, mage)),
        after(10, auraOf(GUARD, 'APPLIED', warlock, mage)),
        after(12, auraOf(BARRIER, 'APPLIED', mage, mage)),
      ),
    );
    expect(rows.map(({ id, influences }) => [id, influences.length])).toEqual([
      ['external/Guard of Ash', 2],
      ['personal/Barrier of Mist', 1],
    ]);
  });

  it('puts the ranks of a spell together', () => {
    const rank = { ...GUARD, auras: [9003], name: 'Guard of Ash' };
    const rows = groupEffects(
      survive(
        after(1, auraOf(GUARD, 'APPLIED', warlock, mage)),
        after(3, auraOf(rank, 'APPLIED', warlock, mage)),
      ),
    );
    expect(rows).toHaveLength(1);
  });

  it('keeps the enemies with the same effect apart', () => {
    const rows = groupEffects(
      survive(
        ...[after(1, hit(boss, mage)), after(1, hit(other, mage))],
        after(2, auraOf(WEAKNESS, 'APPLIED', warlock, boss)),
        after(3, auraOf(WEAKNESS, 'APPLIED', warlock, other)),
      ),
    );
    expect(rows.map(({ group, enemy }) => [group, enemy?.guid])).toEqual([
      ['attacker', BOSS],
      ['attacker', OTHER_BOSS],
    ]);
  });

  it('tells what counts as protection, and what is there all the time', () => {
    const rows = groupEffects(
      survive(
        after(1, auraOf(STANCE, 'APPLIED', mage, mage)),
        after(2, auraOf(GUARD, 'APPLIED', warlock, mage)),
        after(3, debuff('APPLIED', boss, mage)),
        after(4, cast(warlock, {}, { spell: '9008,"Rallying Song",1' })),
      ),
    );
    expect(rows.map(({ defense, group, isCounted }) => [defense.key, group, isCounted])).toEqual([
      ['stance', 'personal', false],
      ['guard', 'external', true],
      ['sunder', 'risk', false],
      ['rally', 'raid', true],
    ]);
  });

  it('leaves out what the catalog does not have', () => {
    const unknown = { name: 'Invented Blessing', auras: [7777] };
    expect(groupEffects(survive(after(1, auraOf(unknown, 'APPLIED', warlock, mage))))).toEqual([]);
  });
});
