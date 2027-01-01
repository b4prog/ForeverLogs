import type { MissType } from '../combat-log/log-event';
import { MAGE, WARLOCK } from '../combat-log/testing/invented-log';
import type { Occurrence } from '../mechanics/find-occurrences';
import type { Cover, CoverStatus } from './find-covers';
import { findStrikes, summarizeStrikes } from './find-strikes';

describe('findStrikes', () => {
  const SPELL = { id: 9100, name: 'Ember Breath', school: 4 };

  /** A hit on the mage at a second. Its place in the log is the same number. */
  function cover(second: number, status: CoverStatus, amount = 100): Cover {
    const avoidedBy: Exclude<MissType, 'ABSORB'> | undefined =
      status === 'avoided' ? 'DODGE' : undefined;
    const impact = {
      ...{ time: second * 1000, index: second, spell: SPELL, kind: 'spell' as const, school: 4 },
      ...{ amount: avoidedBy ? 0 : amount, avoidedBy, absorbed: 0, overkill: 0, blocked: 0 },
      ...{ resisted: 0, crushing: false, critical: false, shields: [] },
      ...{ isDeadly: false, isAfterEnd: false },
    };
    return { impact, active: [], status };
  }

  /** A use of the breath that hit some players at these seconds. */
  function breath(...hits: (readonly [player: string, second: number])[]): Occurrence {
    return {
      time: (hits[0]?.[1] ?? 0) * 1000,
      hits: hits.map(([player, second]) => ({ player, time: second * 1000, spell: SPELL })),
    } as unknown as Occurrence;
  }

  it('takes each hit for a use of its own without the mechanics of a boss', () => {
    const strikes = findStrikes([cover(1, 'covered'), cover(2, 'open')], [], MAGE);
    expect(strikes.map(({ time, status }) => [time, status])).toEqual([
      [1000, 'covered'],
      [2000, 'open'],
    ]);
  });

  it('puts the hits of a single use together', () => {
    const covers = [1, 2, 3, 9].map((second) => cover(second, second === 2 ? 'open' : 'covered'));
    const uses = [breath([MAGE, 1], [WARLOCK, 1], [MAGE, 2], [MAGE, 3]), breath([MAGE, 9])];
    const strikes = findStrikes(covers, uses, MAGE);
    expect(strikes.map(({ covers: hits, status }) => [hits.length, status])).toEqual([
      [3, 'partly'],
      [1, 'covered'],
    ]);
  });

  it('does not take the hits on somebody else for those of the player', () => {
    const strikes = findStrikes(
      [cover(1, 'open'), cover(2, 'open')],
      [breath([WARLOCK, 1], [WARLOCK, 2])],
      MAGE,
    );
    expect(strikes).toHaveLength(2);
  });

  it('tells how well a use with several hits was covered', () => {
    const join = (...statuses: CoverStatus[]) =>
      findStrikes(
        statuses.map((status, index) => cover(index + 1, status)),
        [breath(...statuses.map((_, index) => [MAGE, index + 1] as const))],
        MAGE,
      ).map(({ status }) => status);
    expect(join('covered', 'avoided')).toEqual(['covered']);
    expect(join('covered', 'unsure')).toEqual(['partly']);
    expect(join('unsure', 'open')).toEqual(['unsure']);
    expect(join('avoided', 'open')).toEqual(['open']);
    expect(join('avoided', 'avoided')).toEqual(['avoided']);
  });

  it('counts each use once, and the damage of all hits', () => {
    const covers = [cover(1, 'covered', 300), cover(2, 'open', 100), cover(9, 'avoided')];
    const strikes = findStrikes(covers, [breath([MAGE, 1], [MAGE, 2])], MAGE);
    expect(summarizeStrikes(strikes)).toEqual({
      strikes: 2,
      counts: { covered: 0, partly: 1, unsure: 0, avoided: 1, open: 0 },
      damage: 400,
      coveredDamage: 300,
    });
  });
});
