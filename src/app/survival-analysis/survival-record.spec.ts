import { findDamageTaken } from '../combat-log/find-damage';
import { findDeaths } from '../combat-log/find-deaths';
import { findHealingTaken } from '../combat-log/find-healing';
import { PHYSICAL } from '../combat-log/school';
import {
  absorb,
  BOSS,
  cast,
  death,
  heal,
  hit,
  MAGE,
  meleeLanded,
  OTHER_BOSS,
  shield,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { after, inSeconds } from '../player-analysis/testing/invented-raid';
import type { Cover } from './find-covers';
import { findPressure } from './find-pressure';
import { findStrikes, summarizeStrikes } from './find-strikes';
import { openSurvival, type PlayerSurvival } from './survival-record';
import {
  auraOf,
  BARRIER,
  GUARD,
  IDOL,
  MAGIC_GUARD,
  recordSurvival,
  survive,
  WEAKNESS,
} from './testing/invented-survival';

const [mage, warlock, boss, other] = [unit(MAGE), unit(WARLOCK), unit(BOSS), unit(OTHER_BOSS)];
const KILLED = { health: 0 };

/** The keys of what worked against a hit, or could have. */
function protections(cover?: Cover) {
  return cover?.active
    .filter(({ fit }) => fit !== 'no')
    .map(({ influence }) => influence.defense?.key);
}

function sum(hits: readonly { amount: number }[]): number {
  return hits.reduce((all, { amount }) => all + amount, 0);
}

/** From when to when each effect was there, in seconds. */
function times({ influences }: PlayerSurvival) {
  return influences.map(({ defense, from, to }) => [defense?.key, from / 1000, to / 1000]);
}

describe('SurvivalRecord', () => {
  it('has 600 damage per second over 3 seconds after hits of 900, 600 and 1,200', () => {
    const { impacts } = survive(
      after(0, hit(boss, mage, {}, { amount: 900 })),
      after(1, hit(boss, mage, {}, { amount: 600 })),
      after(3, hit(boss, mage, {}, { amount: 1200 })),
    );
    const steps = findPressure(impacts, 3000);
    const rateAt = (time: number) =>
      (steps.filter((step) => step.time <= time).at(-1)?.amount ?? 0) / 3;
    expect([0, 999, 1000, 2999, 3000].map(rateAt)).toEqual([300, 300, 500, 500, 600]);
  });

  it('shows the protection of another player until it ends', () => {
    const start = after(2, auraOf(GUARD, 'APPLIED', warlock, mage));
    const end = after(5, auraOf(GUARD, 'REMOVED', warlock, mage));
    const [early, late] = [after(3, hit(boss, mage)), after(5, hit(boss, mage))];
    const { covers } = survive(start, early, end, late);
    expect(covers.map(protections)).toEqual([['guard'], []]);
    expect(covers[0]?.active[0]?.influence.provider.player).toBe(WARLOCK);
    expect(covers.map(({ status }) => status)).toEqual(['covered', 'open']);
    // In the same millisecond, the log has the hit first here.
    expect(survive(start, early, late, end).covers.map(protections)).toEqual([
      ['guard'],
      ['guard'],
    ]);
  });

  it('lists two protections at once, but counts the hit once', () => {
    const { covers, guid } = survive(
      after(2, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(2.5, auraOf(BARRIER, 'APPLIED', mage, mage)),
      after(3, hit(boss, mage)),
    );
    expect(protections(covers[0])).toEqual(['guard', 'barrier']);
    const { strikes, counts } = summarizeStrikes(findStrikes(covers, [], guid));
    expect([strikes, counts.covered]).toEqual([1, 1]);
  });

  it('takes neither a weaker boss for a weaker add, nor magic defense for one against blows', () => {
    const { covers } = survive(
      after(1, auraOf(WEAKNESS, 'APPLIED', warlock, boss)),
      after(2, auraOf(MAGIC_GUARD, 'APPLIED', warlock, mage)),
      after(3, meleeLanded(other, mage, { school: PHYSICAL })),
      after(4, meleeLanded(boss, mage, { school: PHYSICAL })),
      after(5, hit(other, mage)),
    );
    expect(covers.map(protections)).toEqual([[], ['weakness'], ['magic-guard']]);
    expect(covers.map(({ status }) => status)).toEqual(['open', 'covered', 'covered']);
  });

  it('has one time for a trinket and one moment for a potion', () => {
    const potion = { spell: '9007,"Potion of Moss",1' };
    const survival = survive(
      // The trinket starts with another ID than that of its effect.
      after(2, cast(mage, {}, { spell: '9005,"Idol of Iron",1' })),
      after(2, auraOf(IDOL, 'APPLIED', mage, mage)),
      after(4, cast(mage, {}, potion)),
      after(4, heal(mage, mage, { ...potion, amount: 400 })),
      after(12, auraOf(IDOL, 'REMOVED', mage, mage)),
    );
    expect(times(survival)).toEqual([['idol', 2, 12]]);
    expect(survival.influences[0]).toMatchObject({ group: 'item', provider: { player: MAGE } });
    expect(survival.uses).toMatchObject([{ time: 4000, recovery: { amount: 400 } }]);
    expect(survival.recoveries).toHaveLength(1);
  });

  it('keeps two lives apart', () => {
    const survival = survive(
      after(5, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(10, hit(boss, mage, KILLED, { amount: 900 })),
      after(10.05, death(mage)),
      after(14, `SPELL_RESURRECT,${warlock},${mage},20484,"Rebirth",8`),
      after(20, cast(mage, { health: 300 })),
      after(25, hit(boss, mage, { health: 100 }, { amount: 200 })),
      after(30, hit(boss, mage, KILLED, { amount: 100 })),
      after(30.05, death(mage)),
    );
    expect(survival.deaths.map(({ time }) => time)).toEqual([10_050, 30_050]);
    expect(inSeconds(survival.dead)).toEqual([
      [10.05, 20],
      [30.05, 60],
    ]);
    // Nothing of the first life is there in the second one.
    expect(times(survival)).toEqual([['guard', 5, 10.05]]);
    expect(survival.covers.map(protections)).toEqual([['guard'], [], []]);
    expect(survival.steps.filter(({ from }) => from > 10_050).map(({ health }) => health)).toEqual([
      ...[300, 100, 0],
    ]);
    expect(survival.steps.some(({ from, to }) => from < 20_000 && to > 10_050)).toBe(false);
  });

  it('invents neither a cause nor a maximum nor a health that the log does not have', () => {
    const { deaths, steps, impacts } = survive(
      after(5, cast(mage, { health: 700, maxHealth: 0 })),
      after(30, cast(mage, { health: 400, maxHealth: 0 })),
      after(40, death(mage)),
    );
    expect(deaths).toHaveLength(1);
    expect(deaths[0]?.killingBlow.kind).toBe('unknown');
    expect(impacts).toEqual([]);
    expect(steps.every(({ max }) => max === undefined)).toBe(true);
    // There is a gap where the health changed at some time.
    expect(inSeconds(steps)).toEqual([
      [5, 10],
      [30, 35],
    ]);
  });

  it('shows a death without any health at all', () => {
    const { deaths, steps, dead } = survive(after(40, death(mage)));
    expect(deaths).toHaveLength(1);
    expect(steps).toEqual([]);
    expect(inSeconds(dead)).toEqual([[40, 60]]);
  });

  it('adds up to what the other views have', () => {
    const record = recordSurvival([
      after(1, shield('APPLIED', warlock, mage, 500)),
      after(2, absorb(boss, mage, warlock, 200)),
      after(2, meleeLanded(boss, mage, { amount: 300, absorbed: 200 }, { health: 700 })),
      after(3, heal(warlock, mage, { amount: 400, overhealing: 100 }, { health: 1000 })),
      after(4, cast(mage, { health: 1500, maxHealth: 1500 })),
      after(5, absorb(boss, mage, warlock, 300)),
      after(5, `SWING_MISSED,${boss},${mage},ABSORB,nil,300,300,nil`),
      after(
        5,
        meleeLanded(boss, mage, { amount: 0, absorbed: 300 }, { health: 1500, maxHealth: 1500 }),
      ),
      after(6, hit(boss, mage, { health: 0, maxHealth: 1500 }, { amount: 2000, overkill: 500 })),
      after(6.05, death(mage)),
      after(7, hit(boss, warlock)),
    ]);
    const { impacts, recoveries, deaths } = record.findPlayer(MAGE);
    const isMage = ({ player }: { player?: string }) => player === MAGE;
    expect(sum(impacts)).toBe(sum(findDamageTaken(record.fight).filter(isMage)));
    expect(sum(impacts)).toBe(2800);
    const shields = impacts.flatMap((impact) => impact.shields);
    expect(sum(recoveries) + sum(shields)).toBe(sum(findHealingTaken(record.fight).filter(isMage)));
    expect([sum(recoveries), sum(shields)]).toEqual([300, 500]);
    expect(impacts.map(({ overkill }) => overkill)).toEqual([0, 0, 500]);
    expect(deaths).toEqual(findDeaths(record.fight).filter(isMage));
  });

  it('only looks at the chosen player, also if several are hit at once', () => {
    const record = recordSurvival([
      ...[after(5, hit(boss, mage, { health: 300 })), after(5, hit(boss, warlock, { health: 50 }))],
    ]);
    const [own, foreign] = [MAGE, WARLOCK].map((guid) => record.findPlayer(guid));
    expect(own?.impacts.map(({ health }) => health?.after)).toEqual([300]);
    expect(foreign?.impacts.map(({ health }) => health?.after)).toEqual([50]);
  });

  it('has an empty life for somebody whom the log does not mention', () => {
    const { lives, impacts, influences } = recordSurvival([]).findPlayer('Player-5001-00000000');
    expect(lives).toHaveLength(1);
    expect([...impacts, ...influences]).toEqual([]);
  });

  it('reads a fight and a player only once', () => {
    const { fight } = recordSurvival([after(5, hit(boss, mage))]);
    const record = openSurvival(fight);
    expect(openSurvival(fight)).toBe(record);
    expect(record.findPlayer(MAGE)).toBe(record.findPlayer(MAGE));
    // The site does not know this boss.
    expect(record.boss).toBeUndefined();
    expect(record.findOccurrences()).toEqual([]);
  });
});
