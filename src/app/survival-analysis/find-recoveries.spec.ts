import { heal, MAGE, state, unit, WARLOCK } from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import { findProvider } from './find-recoveries';
import { recordSurvival, survive } from './testing/invented-survival';

describe('findRecoveries', () => {
  const [mage, warlock] = [unit(MAGE), unit(WARLOCK)];
  const TOTEM = 'Creature-0-5001-3052-41-250009-00004D5E79';
  const totem = `${TOTEM},"Healing Stream Totem",0x2112,0x80000000`;

  it('has what the player got back, and apart from it what was not needed', () => {
    const { recoveries } = survive(
      after(5, heal(warlock, mage, { amount: 300, overhealing: 100, critical: true })),
    );
    expect(recoveries).toEqual([
      {
        time: 5000,
        index: expect.any(Number) as unknown,
        spell: { id: 2054, name: 'Heal', school: 2 },
        amount: 200,
        overhealing: 100,
        critical: true,
        provider: {
          player: WARLOCK,
          unit: expect.objectContaining({ guid: WARLOCK }) as unknown,
        },
        isOwn: false,
        isTick: false,
        health: { before: 700, after: 900, max: 1000 },
      },
    ]);
  });

  it('tells own heals from those of others, and ticks from heals', () => {
    const { recoveries } = survive(
      after(5, heal(mage, mage)),
      after(6, heal(warlock, mage).replace('SPELL_HEAL', 'SPELL_PERIODIC_HEAL')),
      after(7, heal(mage, warlock)),
    );
    expect(recoveries.map(({ isOwn, isTick }) => [isOwn, isTick])).toEqual([
      [true, false],
      [false, true],
    ]);
  });

  it('knows the player behind a totem', () => {
    const summon = `SPELL_SUMMON,${warlock},${totem},5394,"Healing Stream Totem",8`;
    const record = recordSurvival([after(4, summon), after(5, heal(totem, mage))]);
    const [recovery] = record.findPlayer(MAGE).recoveries;
    expect(recovery?.provider).toMatchObject({ player: WARLOCK, unit: { guid: TOTEM } });
    expect(findProvider(record.fight)).toEqual({ player: undefined, unit: undefined });
  });

  it('leaves out heals after the end of the fight and a maximum that does not fit', () => {
    const { recoveries } = survive(
      after(5, heal(warlock, mage, {}, { health: 900, maxHealth: 800 })),
      after(60.1, heal(warlock, mage)),
    );
    expect(recoveries.map(({ health }) => health)).toEqual([
      { before: 800, after: 900, max: undefined },
    ]);
  });

  it('does not count what shields absorbed as a heal', () => {
    const missed = `SPELL_MISSED,${warlock},${mage},116,"Frostbolt",16,ABSORB,nil,100,100,nil,ST`;
    expect(survive(after(5, missed), after(6, state(mage))).recoveries).toEqual([]);
  });
});
