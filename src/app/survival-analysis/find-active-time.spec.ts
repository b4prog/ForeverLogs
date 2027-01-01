import {
  BOSS,
  cast,
  death,
  hit,
  MAGE,
  OTHER_BOSS,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import { findActiveTime, findProtectedTime } from './find-active-time';
import {
  auraOf,
  BARRIER,
  GUARD,
  MAGIC_GUARD,
  recordSurvival,
  STANCE,
  WEAKNESS,
} from './testing/invented-survival';

const [mage, warlock, boss, other] = [unit(MAGE), unit(WARLOCK), unit(BOSS), unit(OTHER_BOSS)];

describe('findActiveTime', () => {
  it('counts each moment once, and only while the player was alive', () => {
    const periods = [
      { from: 0, to: 10_000 },
      { from: 5000, to: 15_000 },
      { from: 18_000, to: 30_000 },
    ];
    const alive = [
      { from: 0, to: 20_000 },
      { from: 40_000, to: 60_000 },
    ];
    expect(findActiveTime(periods, { alive })).toEqual({ active: 17_000, alive: 40_000 });
  });
});

describe('findProtectedTime', () => {
  it('only counts what works against the attack', () => {
    const record = recordSurvival([
      after(0, auraOf(STANCE, 'APPLIED', mage, mage)),
      after(5, auraOf(BARRIER, 'APPLIED', mage, mage)),
      after(8, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(10, auraOf(BARRIER, 'REMOVED', mage, mage)),
      after(12, auraOf(GUARD, 'REMOVED', warlock, mage)),
      after(20, auraOf(MAGIC_GUARD, 'APPLIED', warlock, mage)),
      after(25, auraOf(MAGIC_GUARD, 'REMOVED', warlock, mage)),
      after(30, hit(boss, mage)),
      after(31, hit(boss, mage, { health: 0 }, { spell: '9,"Smash",1', school: 1, amount: 900 })),
      after(40, death(mage)),
      after(50, cast(mage)),
    ]);
    const survival = record.findPlayer(MAGE);
    const [spell, smash] = survival.impacts;
    const measure = (attack = spell) =>
      attack && findProtectedTime(survival, attack, record.context);
    expect(measure()).toEqual({ active: 12_000, alive: 50_000 });
    expect(measure(smash)).toEqual({ active: 7000, alive: 50_000 });
  });

  it('leaves out what another enemy had', () => {
    const record = recordSurvival([
      after(5, auraOf(WEAKNESS, 'APPLIED', warlock, boss)),
      after(8, auraOf(WEAKNESS, 'REMOVED', warlock, boss)),
      ...[after(10, hit(boss, mage)), after(11, hit(other, mage))],
    ]);
    const survival = record.findPlayer(MAGE);
    expect(
      survival.impacts.map((attack) => findProtectedTime(survival, attack, record.context).active),
    ).toEqual([3000, 0]);
  });
});
