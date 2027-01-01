import { heal, MAGE, unit, WARLOCK } from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import { recordSurvival } from '../survival-analysis/testing/invented-survival';
import { listHeals } from './list-heals';

describe('listHeals', () => {
  it('has each healer and spell in a row, with the most healing first', () => {
    const [mage, warlock] = [unit(MAGE), unit(WARLOCK)];
    const record = recordSurvival([
      after(1, heal(mage, mage, { amount: 100 })),
      after(2, heal(warlock, mage, { amount: 500, overhealing: 200 })),
      after(3, heal(warlock, mage, { amount: 400, overhealing: 400 })),
    ]);
    const players = new Map(record.fight.players.map((player) => [player.guid, player]));
    const [first, second] = listHeals(record.findPlayer(MAGE).recoveries, players);
    expect(first).toMatchObject({ detail: 'from Morthan Duskweaver', figure: '300' });
    // The second heal was of no use, so its mark is lower.
    expect(first?.shapes).toEqual([{ kind: 'other', path: 'M2000,100V0M3000,100V60' }]);
    expect(first?.summary).toBe('0:02 300 healed, 200 overhealing, 0:03 0 healed, 400 overhealing');
    expect(first?.read(2050, 100)).toBe('0:02.000 300 healed, 200 overhealing');
    expect(second).toMatchObject({ detail: 'from Ilvara Dawnwhisper', figure: '100' });
    expect(second?.shapes).toMatchObject([{ kind: 'own' }]);
  });
});
