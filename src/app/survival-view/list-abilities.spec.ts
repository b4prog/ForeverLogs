import { PHYSICAL } from '../combat-log/school';
import {
  BOSS,
  castStart,
  cast,
  hit,
  MAGE,
  meleeLanded,
  unit,
} from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import { recordSurvival } from '../survival-analysis/testing/invented-survival';
import { listAbilities } from './list-abilities';

describe('listAbilities', () => {
  const [mage, boss] = [unit(MAGE), unit(BOSS)];
  const SLAM = { spell: '20,"Slam",1' };

  function list(tankBusters: number[], ...events: string[]) {
    const { record, fight, ...rest } = recordSurvival(events);
    const players = new Map(fight.players.map((player) => [player.guid, player]));
    const survival = recordSurvival(events).findPlayer(MAGE);
    expect(rest.deaths).toEqual([]);
    return listAbilities(survival.covers, {
      casts: record.casts,
      players,
      tankBusters: new Set(tankBusters),
    });
  }

  it('has the tank busters first, and then what did the most damage', () => {
    const abilities = list(
      [20],
      after(1, hit(boss, mage, {}, { amount: 300 })),
      after(2, meleeLanded(boss, mage, { amount: 900, school: PHYSICAL })),
      after(3, hit(boss, mage, {}, { ...SLAM, amount: 100 })),
    );
    expect(abilities.map(({ name, detail, figure }) => [name, detail, figure])).toEqual([
      ['Slam', 'tank buster', '1×'],
      ['Melee', undefined, '1×'],
      ['Frostbolt', undefined, '1×'],
    ]);
  });

  it('draws the hits, what the player avoided, and the casts that take time', () => {
    const [slam] = list(
      [],
      after(4, castStart(boss, SLAM.spell)),
      after(6, cast(boss, {}, SLAM)),
      after(6, hit(boss, mage, {}, SLAM)),
      after(9, `SPELL_MISSED,${boss},${mage},20,"Slam",1,DODGE,nil,ST`),
    );
    expect(slam?.shapes).toEqual([
      { kind: 'cast', path: 'M4000,100V50H6000V100Z' },
      { kind: 'hit', path: 'M6000,100V0' },
      { kind: 'avoided', path: 'M9000,100V60' },
    ]);
    expect(slam?.figure).toBe('2×');
  });

  it('tells what there was at a time, and who did it', () => {
    const [slam] = list(
      [],
      after(4, castStart(boss, SLAM.spell)),
      after(6, cast(boss, {}, SLAM)),
      after(6.25, hit(boss, mage, {}, { ...SLAM, amount: 300 })),
    );
    expect(slam?.read(6300, 100)).toBe('0:06.250 300 damage, from Frost Warden');
    expect(slam?.read(5000, 100)).toBe('Cast from 0:04.000, finished at 0:06.000');
    expect(slam?.read(2000, 100)).toBeUndefined();
    expect(slam?.summary).toBe('0:06 300 damage');
  });
});
