import { BOSS, cast, death, heal, MAGE, unit, WARLOCK } from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import {
  GUARD,
  PLAY_DEAD,
  POTION,
  RALLY,
  recordSurvival,
  survive,
} from './testing/invented-survival';

describe('findUses', () => {
  const [mage, warlock] = [unit(MAGE), unit(WARLOCK)];
  const potion = { spell: '9007,"Potion of Moss",1' };
  const rally = { spell: '9008,"Rallying Song",1' };

  it('has a potion once, with what it healed', () => {
    const { uses, influences } = survive(
      after(5, cast(mage, {}, potion)),
      after(5, heal(mage, mage, { ...potion, amount: 400, overhealing: 150 })),
    );
    expect(influences).toEqual([]);
    expect(uses).toMatchObject([
      {
        time: 5000,
        defense: POTION,
        group: 'consumable',
        provider: { player: MAGE },
        recovery: { amount: 250, overhealing: 150 },
        isReachUnknown: false,
      },
    ]);
    expect(uses).toHaveLength(1);
  });

  it('only tells that somebody used what the log never shows on a player', () => {
    const record = recordSurvival([after(5, cast(warlock, {}, rally))]);
    const expected = { time: 5000, defense: RALLY, group: 'raid', provider: { player: WARLOCK } };
    expect(record.findPlayer(MAGE).uses).toMatchObject([{ ...expected, isReachUnknown: true }]);
    expect(record.findPlayer(WARLOCK).uses).toMatchObject([{ ...expected, isReachUnknown: false }]);
    expect(record.findPlayer(MAGE).covers).toEqual([]);
  });

  it('knows from a feigned death that the player used what has no cast in the log', () => {
    const events = [
      after(5, death(mage, { feigned: true })),
      after(6, death(warlock, { feigned: true })),
      after(7, death(BOSS, { feigned: true })),
      after(8, death(mage)),
    ];
    const { uses, deaths } = survive(...events);
    expect(uses).toMatchObject([
      { time: 5000, defense: PLAY_DEAD, group: 'personal', provider: { player: MAGE } },
    ]);
    expect(uses).toHaveLength(1);
    expect(deaths).toHaveLength(1);
  });

  it('does not take a cast for a protection that should have an aura', () => {
    const guard = { spell: `9002,"${GUARD.name}",1`, target: mage };
    expect(survive(after(5, cast(warlock, {}, guard))).uses).toEqual([]);
  });

  it('leaves out ticks, empty heals, what the catalog does not have and what came after the end', () => {
    const { uses } = survive(
      after(5, heal(mage, mage, potion).replace('SPELL_HEAL', 'SPELL_PERIODIC_HEAL')),
      after(6, heal(mage, mage, { ...potion, amount: 0 })),
      after(7, heal(mage, mage)),
      after(60.1, heal(mage, mage, potion)),
      after(60.1, cast(warlock, {}, rally)),
    );
    expect(uses).toEqual([]);
  });
});
