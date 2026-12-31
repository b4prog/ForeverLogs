import {
  aura,
  BOSS,
  cast,
  combatantInfo,
  death,
  energize,
  heal,
  hit,
  MAGE,
  melee,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import type { LossCheck } from './check';
import type { Finding } from './finding';
import { after, inventRaid, runCheck } from './testing/invented-raid';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
const [FIRST_STANCE, SECOND_STANCE] = [2457, 71];
const OTHER_SPELL = '587,"Conjure Food",64';

/** What the player has in a state: the amount, the maximum, and what the cast cost. */
type Power = readonly [amount: number, max: number, cost?: number];

const TYPES = { mana: 0, rage: 1, energy: 3 };

/** Writes it as the log does, where rage has ten times as much. */
function powerOf(resource: LossCheck['resource'], [amount, max, cost = 0]: Power) {
  const unitSize = resource === 'rage' ? 10 : 1;
  const amounts = [amount, max, cost].map((value) => value * unitSize);
  return { power: [TYPES[resource], ...amounts].join() };
}

function run(check: Omit<LossCheck, 'kind' | 'advice'>, events: readonly string[], changes = {}) {
  return runCheck({ kind: 'loss', ...check, advice: 'Use it.' }, inventRaid(events, changes));
}

/** Gives when each loss was, in seconds, and how much it was. */
function listLosses(finding?: Finding): number[][] | undefined {
  return finding?.losses?.map(({ from, to, amount }) => [
    from / 1000,
    to / 1000,
    Number(amount.toFixed(2)),
  ]);
}

describe('checkLoss with energy', () => {
  /** The player casts something, or only shows what the bar has. */
  function show(second: number, ...power: Power): string {
    return after(second, cast(mage, powerOf('energy', power)));
  }

  it('estimates what came back while the bar was full, whatever its maximum is', () => {
    const events = [
      ...[show(0, 110, 110, 50), show(0.1, 60, 110)],
      ...[show(4, 100, 110, 50), show(4.1, 50, 110)],
      ...[show(12, 110, 110), show(14, 110, 110, 50)],
    ];
    const finding = run({ resource: 'energy' }, events);
    expect(listLosses(finding)).toEqual([[10, 14, 40]]);
    expect(finding).toMatchObject({ done: 40, possible: 60 + 140, value: 0.2, rating: 'poor' });
  });

  it('knows exactly what a spell had no room for', () => {
    const events = [
      show(0, 20, 100),
      after(5, energize(mage, '30.0000,10.0000,3,100', powerOf('energy', [100, 100]))),
      show(5.1, 100, 100, 60),
      // Combo points are no energy.
      after(10.1, energize(mage, '1.0000,2.0000,4,5', powerOf('energy', [90, 100]))),
    ];
    const finding = run({ resource: 'energy' }, events);
    expect(listLosses(finding)).toEqual([[5, 5.1, 11]]);
    expect(finding?.possible).toBeCloseTo(20 + 141);
  });

  it('knows that the log can show old values', () => {
    const mana = energize(mage, '36.0000,0.0000,0,9000', powerOf('energy', [50, 100]));
    const events = [
      ...[show(0, 0, 100), show(5, 50, 100)],
      after(6, mana.replace('SPELL_ENERGIZE', 'SPELL_PERIODIC_ENERGIZE')),
      after(7, energize(mage, '20.0000,0.0000,3,100', powerOf('energy', [70, 100]))),
      ...[show(8, 70, 100, 10), show(8.1, 60, 100), show(10, 100, 100)],
    ];
    const finding = run({ resource: 'energy' }, events);
    expect(listLosses(finding)).toEqual([[9, 10, 10]]);
    expect(finding?.possible).toBeCloseTo(100 + 20);
  });

  it('does not count the time without an enemy, or after a death', () => {
    const events = [show(0, 100, 100), show(20, 100, 100), show(40, 100, 100)];
    const fighting = [0, 5, 10].map((second) => after(second, hit(warlock, boss)));
    const finding = run({ resource: 'energy' }, events, { fighting });
    expect(listLosses(finding)).toEqual([[0, 10.001, 100.01]]);
    expect(finding?.possible).toBeCloseTo(100 + 100.01);
    const dead = run({ resource: 'energy' }, [...events, after(30, death(mage))]);
    expect(listLosses(dead)).toEqual([[0, 30, 300]]);
  });

  it('only counts the time in which the player has this resource', () => {
    const rage = (second: number) => after(second, cast(mage, powerOf('rage', [100, 100])));
    const events = [show(0, 100, 100), rage(10), rage(20), show(30, 100, 100), show(40, 50, 100)];
    expect(run({ resource: 'rage' }, events)?.time).toEqual([{ from: 10_000, to: 20_000 }]);
  });

  it('tells nothing about a player who hardly ever has this resource, or if the log does not tell', () => {
    expect(run({ resource: 'rage' }, [show(0, 100, 100), show(20, 100, 100)])).toBeUndefined();
    expect(run({ resource: 'energy' }, [show(0, 100, 100), show(9, 100, 100)])).toBeUndefined();
    const info = after(0, combatantInfo(MAGE, 1482, []));
    expect(run({ resource: 'energy' }, [info])).toBeUndefined();
  });
});

describe('checkLoss with mana', () => {
  function show(second: number, ...power: Power): string {
    return after(second, cast(mage, powerOf('mana', power)));
  }

  it('learns how fast it comes back, which is slower after a cast', () => {
    const cheap = cast(mage, powerOf('mana', [10_000, 10_000, 100]), { spell: OTHER_SPELL });
    const events = [
      ...[show(0, 10_000, 10_000, 500), show(0.1, 9500, 10_000)],
      // It is 10 in a second at first, and 40 as soon as the cast was five seconds ago.
      ...[show(1, 9510, 10_000), show(5, 9550, 10_000), show(9, 9710, 10_000)],
      ...[after(19, cheap), show(19.1, 9900, 10_000), show(29, 10_000, 10_000, 500)],
      // This time, the cast cost less than usual.
      show(29.1, 9800, 10_000),
    ];
    const finding = run({ resource: 'mana' }, events);
    expect(listLosses(finding)).toEqual([
      [16.25, 19, 110],
      [23, 29, 150],
    ]);
    expect(finding?.possible).toBeCloseTo(9500 + 861);
  });

  it('also learns it from a player who casts all the time', () => {
    const potion = energize(mage, '6440.0000,0.0000,0,10000', powerOf('mana', [10_000, 10_000]));
    const events = [
      ...[show(0, 5000, 10_000, 500), show(0.1, 4500, 10_000), show(2, 4520, 10_000, 500)],
      ...[show(2.1, 4020, 10_000), show(4, 4040, 10_000, 500), show(4.1, 3540, 10_000)],
      ...[after(6, potion), show(8, 10_000, 10_000, 500), show(8.1, 9500, 10_000)],
      show(12, 9540, 10_000),
    ];
    expect(listLosses(run({ resource: 'mana' }, events))).toEqual([[6, 8, 20]]);
  });

  it('knows that what comes again and again shows, even if the rest is old', () => {
    const tick = energize(mage, '10.0000,0.0000,0,10000', powerOf('mana', [9930, 10_000]));
    const events = [
      ...[show(0, 9600, 10_000), show(8, 9920, 10_000)],
      after(10, tick.replace('SPELL_ENERGIZE', 'SPELL_PERIODIC_ENERGIZE')),
      show(12, 10_000, 10_000),
    ];
    expect(listLosses(run({ resource: 'mana' }, events))).toEqual([[10, 12, 80]]);
  });

  it('knows that it comes back much faster with Innervate', () => {
    const events = [
      ...[show(0, 1000, 5000), show(10, 1400, 5000), show(14, 3400, 5000), show(20, 5000, 5000)],
      ...[after(10, aura('APPLIED', warlock, mage, 29166))],
      after(20, aura('REMOVED', warlock, mage, 29166)),
    ];
    expect(listLosses(run({ resource: 'mana' }, events))).toEqual([[17.2, 20, 1400]]);
  });

  it('takes the usual speed if there never was any room during Innervate', () => {
    const events = [
      ...[show(0, 9000, 10_000), show(10, 9400, 10_000), show(25, 10_000, 10_000)],
      ...[after(25, aura('APPLIED', warlock, mage, 29166)), show(30, 10_000, 10_000)],
      after(30, aura('REMOVED', warlock, mage, 29166)),
    ];
    expect(listLosses(run({ resource: 'mana' }, events))).toEqual([[25, 30, 200]]);
  });

  it('knows that a boss can fill the bar at once', () => {
    const events = [
      ...[show(0, 1000, 10_000), show(5, 1200, 10_000), show(6, 9400, 10_000)],
      ...[show(11, 9600, 10_000), show(26, 10_000, 10_000)],
    ];
    expect(listLosses(run({ resource: 'mana' }, events))).toEqual([[21, 26, 200]]);
  });

  it('tells nothing if it cannot learn how fast it comes back', () => {
    const events = [show(0, 1000, 1000), show(30, 1000, 1000), show(60, 1000, 1000)];
    expect(run({ resource: 'mana' }, events)).toBeUndefined();
  });
});

describe('checkLoss with rage', () => {
  const FULL: Power = [100, 100];

  function show(second: number, ...power: Power): string {
    return after(second, cast(mage, powerOf('rage', power)));
  }

  function swing(second: number, power: Power, damage = {}): string {
    return after(second, melee(mage, boss, damage, powerOf('rage', power)));
  }

  function injure(second: number, power: Power, damage: object): string {
    return after(second, hit(boss, mage, powerOf('rage', power), damage));
  }

  it('learns how much each hit gives', () => {
    const events = [
      show(0, 0, 100),
      // Its damage does not matter for a swing, but for an injury.
      ...[swing(2, [10, 100], { amount: 100 }), swing(4, [20, 100], { amount: 300 })],
      ...[swing(6, [40, 100], { critical: true }), injure(8, [45, 100], { amount: 500 })],
      after(10, energize(mage, '50.0000,0.0000,1,100', powerOf('rage', [95, 100]))),
      ...[swing(12, FULL), swing(14, FULL, { critical: true })],
      injure(16, FULL, { amount: 800, absorbed: 200 }),
      after(18, energize(mage, '0.0000,7.0000,1,100', powerOf('rage', FULL))),
      ...[show(20, 100, 100, 30), show(20.1, 70, 100)],
    ];
    const finding = run({ resource: 'rage' }, events);
    expect(listLosses(finding)).toEqual([[12, 20, 42]]);
    expect(finding?.possible).toBeCloseTo(142);
  });

  it('shares out what comes without a hit among all other events', () => {
    const events = [
      ...[show(0, 10, 100), show(2, 10, 100), show(4, 10, 100), show(6, 10, 100)],
      ...[show(8, 14, 100), show(10, ...FULL), show(12, ...FULL)],
    ];
    // It was a single one in each of four steps on average. The first one with a full bar gave much more.
    expect(listLosses(run({ resource: 'rage' }, events))).toEqual([[10, 12, 1]]);
  });

  it('knows that a cast can cost less than the log tells, or nothing at all', () => {
    const events = [
      ...[show(0, 50, 100, 30), show(0.1, 30, 100), show(5, 30, 100, 30), show(5.1, 30, 100)],
      after(8, energize(mage, '70.0000,0.0000,1,100', powerOf('rage', FULL))),
      ...[show(10, ...FULL), swing(12, FULL)],
    ];
    expect(run({ resource: 'rage' }, events)).toMatchObject({ losses: [], possible: 30 + 70 });
  });

  describe('after a change of the stance', () => {
    const CHANGE = {
      resource: 'rage',
      change: {
        of: 'stance',
        auras: { name: 'Battle Stance', hasOtherNames: true, ids: [FIRST_STANCE, SECOND_STANCE] },
      },
    } as const;

    it('finds what it cost', () => {
      const events = [
        ...[after(1, aura('APPLIED', mage, mage, FIRST_STANCE)), show(5, 60, 100)],
        ...[after(10, aura('REMOVED', mage, mage, FIRST_STANCE)), show(10, 60, 100)],
        after(10, heal(warlock, mage, {}, powerOf('rage', [25, 100]))),
        ...[after(10, aura('APPLIED', mage, mage, SECOND_STANCE)), show(15, 25, 100)],
        // The log can tell what is left a little later. This one kept all of it.
        ...[after(20, aura('REMOVED', mage, mage, SECOND_STANCE)), show(20.1, 5, 100)],
        ...[after(30, aura('APPLIED', mage, mage, FIRST_STANCE)), show(29, 5, 100)],
        ...[after(35, aura('REMOVED', mage, mage, FIRST_STANCE)), show(36, 5, 100)],
        // This is no stance, and something else used the rage.
        ...[after(1, aura('APPLIED', mage, mage)), after(40, aura('REMOVED', mage, mage))],
        show(40, 0, 100),
      ];
      const finding = run(CHANGE, events);
      expect(finding?.losses).toEqual([
        { from: 10_000, to: 10_000, amount: 35, isChange: true },
        { from: 20_000, to: 20_000, amount: 20, isChange: true },
      ]);
      expect(finding).toMatchObject({ done: 55, possible: 60 });
    });

    it('is no change if the player dies, or if the fight is over', () => {
      const events = [
        ...[after(1, aura('APPLIED', mage, mage, FIRST_STANCE)), show(5, 60, 100)],
        ...[after(20, aura('REMOVED', mage, mage, FIRST_STANCE)), after(20, death(mage))],
        show(20.1, 0, 100),
      ];
      expect(run(CHANGE, events)?.losses).toEqual([]);
    });
  });
});
