import { PHYSICAL } from '../combat-log/school';
import {
  absorb,
  BOSS,
  combatantInfo,
  debuff,
  hit,
  MAGE,
  meleeLanded,
  OTHER_BOSS,
  shield,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import type { Defense } from '../defenses/defense';
import { indexDefenses } from '../defenses/defenses';
import { after, inventRaid } from '../player-analysis/testing/invented-raid';
import type { Cover } from './find-covers';
import { SurvivalRecord } from './survival-record';
import {
  auraOf,
  BARRIER,
  GUARD,
  MAGIC_GUARD,
  STANCE,
  survive,
  WEAKNESS,
} from './testing/invented-survival';

const [mage, warlock, boss, other] = [unit(MAGE), unit(WARLOCK), unit(BOSS), unit(OTHER_BOSS)];

/** The status of each hit, and how well each active effect works against it. */
function read(covers: readonly Cover[]) {
  return covers.map(({ status, active }) => [
    status,
    ...active.map(
      ({ influence: { defense, span }, fit }) => `${defense?.key ?? span.spell.name} ${fit}`,
    ),
  ]);
}

describe('findCovers', () => {
  const blow = meleeLanded(boss, mage, { school: PHYSICAL });
  const spell = hit(boss, mage);

  it('has what was active at each hit, with who gave it', () => {
    const { covers } = survive(
      after(1, blow),
      after(2, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(3, blow),
      after(5, auraOf(GUARD, 'REMOVED', warlock, mage)),
      after(6, blow),
    );
    expect(read(covers)).toEqual([['open'], ['covered', 'guard yes'], ['open']]);
    expect(covers[1]?.active[0]?.influence.provider.player).toBe(WARLOCK);
  });

  it('goes by the order of the log in the same millisecond', () => {
    const start = after(2, auraOf(GUARD, 'APPLIED', warlock, mage));
    const end = after(5, auraOf(GUARD, 'REMOVED', warlock, mage));
    const statuses = (...lines: string[]) => survive(...lines).covers.map(({ status }) => status);
    expect(statuses(start, end, after(5, blow))).toEqual(['open']);
    expect(statuses(start, after(5, blow), end)).toEqual(['covered']);
    expect(statuses(after(2, blow), start, end)).toEqual(['open']);
    expect(statuses(start, after(2, blow), end)).toEqual(['covered']);
  });

  it('only counts what works against the kind of hit', () => {
    const { covers } = survive(
      after(1, auraOf(MAGIC_GUARD, 'APPLIED', warlock, mage)),
      ...[after(2, blow), after(3, spell)],
    );
    expect(read(covers)).toEqual([
      ['open', 'magic-guard no'],
      ['covered', 'magic-guard yes'],
    ]);
  });

  it('only counts what an enemy has for the hits of that enemy', () => {
    const { covers } = survive(
      after(1, auraOf(WEAKNESS, 'APPLIED', warlock, boss)),
      ...[after(2, blow), after(3, meleeLanded(other, mage, { school: PHYSICAL }))],
      after(4, meleeLanded('0000000000000000,nil,0x80000000,0x80000000', mage)),
    );
    expect(read(covers)).toEqual([
      ['covered', 'weakness yes'],
      ['open'],
      // The log does not tell who attacked, so it could have been this enemy.
      ['unsure', 'weakness unsure'],
    ]);
  });

  it('does not count what is there all the time, a risk or an unknown effect', () => {
    const { covers } = survive(
      after(1, auraOf(STANCE, 'APPLIED', mage, mage)),
      after(2, debuff('APPLIED', boss, mage)),
      after(3, auraOf({ name: 'Blink', auras: [1953] }, 'APPLIED', mage, mage)),
      after(4, blow),
    );
    expect(read(covers)).toEqual([['open', 'stance yes', 'sunder yes', 'Blink no']]);
  });

  it('tells what the player avoided without any protection', () => {
    const missed = `SPELL_MISSED,${boss},${mage},116,"Frostbolt",16,RESIST,nil,0,ST`;
    const { covers } = survive(
      after(5, missed),
      after(6, auraOf(BARRIER, 'APPLIED', mage, mage)),
      after(7, missed),
    );
    expect(read(covers)).toEqual([['avoided'], ['covered', 'barrier yes']]);
  });

  it('still has a shield that the hit used up', () => {
    const { covers } = survive(
      after(1, shield('APPLIED', warlock, mage, 300)),
      after(5, absorb(boss, mage, warlock, 300)),
      after(5, shield('REMOVED', warlock, mage, 0)),
      after(5, meleeLanded(boss, mage, { amount: 100, absorbed: 300 })),
      after(6, blow),
    );
    expect(read(covers)).toEqual([['covered', 'shield yes'], ['open']]);
  });

  describe('with a talent or a doubt', () => {
    const TALENT = 105_634;

    /** The status of a hit while the mage has this defense, which the warlock gave. */
    function check(defense: Defense, ...lines: string[]) {
      const { fight } = inventRaid([
        ...lines,
        after(1, auraOf(defense, 'APPLIED', warlock, mage)),
        after(5, blow),
      ]);
      const record = new SurvivalRecord(fight, indexDefenses([defense]));
      return record.findPlayer(MAGE).covers.map(({ status }) => status);
    }

    it('needs the talent of the caster', () => {
      const guard = { ...GUARD, talent: TALENT };
      const info = (...talents: (readonly [number, number])[]) =>
        after(0, combatantInfo(WARLOCK, 1490, [], WARLOCK, { talents }));
      expect(check(guard, info([TALENT, 1]))).toEqual(['covered']);
      expect(check(guard, info([1, 1]))).toEqual(['open']);
      // Without any information about the caster, nobody knows.
      expect(check(guard)).toEqual(['unsure']);
    });

    it('is not sure about what the catalog is not sure about', () => {
      expect(check({ ...GUARD, doubt: 'whether it works' })).toEqual(['unsure']);
      expect(check({ ...MAGIC_GUARD, doubt: 'whether it works' })).toEqual(['open']);
    });
  });
});
