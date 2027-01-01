import { PHYSICAL } from '../combat-log/school';
import { BOSS, hit, MAGE, meleeLanded, unit, WARLOCK } from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import { auraOf, MAGIC_GUARD, survive } from '../survival-analysis/testing/invented-survival';
import { drawCovers } from './list-covers';

describe('drawCovers', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  it('shows at each hit whether there was protection, and not only by color', () => {
    const { covers } = survive(
      after(1, auraOf(MAGIC_GUARD, 'APPLIED', warlock, mage)),
      after(2, hit(boss, mage)),
      after(3, meleeLanded(boss, mage, { school: PHYSICAL })),
      after(4, `SWING_MISSED,${boss},${mage},PARRY,nil`),
    );
    const track = drawCovers(covers);
    expect(track.figure).toBe('1/3');
    expect(track.summary).toBe('Covered 1, Not clear 0, No protection seen 1, Avoided 1');
    expect(track.shapes).toEqual([
      { kind: 'covered', path: 'M2000,100V0' },
      { kind: 'unsure', path: '' },
      { kind: 'open', path: 'M3000,100V65' },
      { kind: 'avoided', path: 'M4000,100V85' },
    ]);
    expect(track.read(3100, 200)).toBe('0:03.000 no protection seen');
    expect(track.read(9000, 200)).toBeUndefined();
  });
});
