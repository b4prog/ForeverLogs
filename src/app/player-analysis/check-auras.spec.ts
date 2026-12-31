import {
  aura,
  BOSS,
  cast,
  castStart,
  death,
  debuff,
  MAGE,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import type { Ability, ProcCheck, RenewalCheck, UptimeCheck } from './check';
import { after, inSeconds, inventRaid, runCheck } from './testing/invented-raid';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
/** What `debuff` and `aura` write. */
const SUNDER_ARMOR: Ability = { name: 'Sunder Armor', ids: [7386, 11597] };
const ARCANE_INTELLECT: Ability = { name: 'Arcane Intellect', ids: [10157] };
const FROSTBOLT: Ability = { name: 'Frostbolt', ids: [116] };

describe('checkUptime', () => {
  const ON_ENEMY: UptimeCheck = {
    kind: 'uptime',
    aura: SUNDER_ARMOR,
    on: 'enemy',
    advice: 'Renew it.',
  };
  const ON_PLAYER: Partial<UptimeCheck> = { aura: ARCANE_INTELLECT, on: 'player' };
  const ON_RAID: Partial<UptimeCheck> = { aura: ARCANE_INTELLECT, on: 'raid' };

  /** Tells for how much of the time the aura was there, and when. */
  function check(changes: Partial<UptimeCheck>, ...events: string[]) {
    const finding = runCheck({ ...ON_ENEMY, ...changes }, inventRaid(events));
    return finding && [finding.value, ...(inSeconds(finding.periods) ?? [])];
  }

  it('finds when an enemy had something of the player', () => {
    const own = [
      after(10, debuff('APPLIED', mage, boss)),
      after(25, debuff('REMOVED', mage, boss)),
      after(45, debuff('APPLIED', mage, boss)),
    ];
    expect(check({}, ...own)).toEqual([0.5, [10, 25], [45, 60]]);
    const other = after(10, debuff('APPLIED', warlock, boss));
    expect(check({}, other, after(11, cast(mage)))).toEqual([0]);
  });

  it('also counts what others cast if it is for everybody, but only for those who cast it', () => {
    const others = [
      after(0, debuff('APPLIED', warlock, boss)),
      after(30, debuff('REMOVED', warlock, boss)),
      after(31, cast(mage)),
    ];
    expect(check({ isShared: true }, ...others)).toBeUndefined();
    const own = [
      after(30, debuff('APPLIED', mage, boss)),
      after(45, debuff('REMOVED', mage, boss)),
    ];
    expect(check({ isShared: true }, ...others, ...own)).toEqual([0.75, [0, 45]]);
  });

  it('finds when the player had a buff, whoever cast it', () => {
    const buffs = [
      after(0, aura('APPLIED', warlock, mage)),
      after(15, aura('REMOVED', warlock, mage)),
      after(20, aura('APPLIED', mage, warlock)),
    ];
    expect(check(ON_PLAYER, ...buffs)).toEqual([0.25, [0, 15]]);
  });

  it('finds when somebody of the raid had a buff of the player', () => {
    const buffs = [
      after(0, aura('APPLIED', mage, mage)),
      after(15, aura('REMOVED', mage, mage)),
      after(12, aura('APPLIED', mage, warlock)),
      after(30, aura('REMOVED', mage, warlock)),
      // This one is not of the player.
      after(40, aura('APPLIED', warlock, mage)),
    ];
    expect(check(ON_RAID, ...buffs)).toEqual([0.5, [0, 30]]);
  });

  it('can ask for a number of stacks', () => {
    const stacks = [
      after(6, debuff('APPLIED', mage, boss)),
      after(12, debuff('APPLIED_DOSE', mage, boss, 2)),
      after(18, debuff('APPLIED_DOSE', mage, boss, 3)),
      after(24, debuff('REMOVED_DOSE', mage, boss, 1)),
      after(48, debuff('REMOVED', mage, boss)),
    ];
    expect(check({}, ...stacks)).toEqual([0.7, [6, 48]]);
    expect(check({ stacks: 2 }, ...stacks)).toEqual([0.2, [12, 24]]);
  });

  it('counts nothing as never there, unless the player can do without it', () => {
    expect(check({}, after(1, cast(mage)))).toEqual([0]);
    expect(check({ isOptional: true }, after(1, cast(mage)))).toBeUndefined();
  });

  it('does not count the time of a dead player, and tells nothing about a short time', () => {
    const [start, end] = [
      after(0, debuff('APPLIED', mage, boss)),
      after(10, debuff('REMOVED', mage, boss)),
    ];
    expect(check({}, start, end, after(20, death(mage)))).toEqual([0.5, [0, 10]]);
    expect(check({}, start, end, after(9, death(mage)))).toBeUndefined();
  });

  it('rates the time by the goal, and has the name of the spell from the log', () => {
    const raid = inventRaid([after(15, debuff('APPLIED', mage, boss))]);
    expect(runCheck(ON_ENEMY, raid)).toMatchObject({ value: 0.75, rating: 'fair' });
    const strict = { ...ON_ENEMY, goal: { good: 0.98, fair: 0.9 } };
    expect(runCheck(strict, raid)).toMatchObject({ rating: 'poor', spell: { id: 11597 } });
  });
});

describe('checkProc', () => {
  const PROC: ProcCheck = {
    kind: 'proc',
    aura: ARCANE_INTELLECT,
    usedBy: FROSTBOLT,
    advice: 'Use it.',
  };
  const frostbolt = cast(mage, {}, { spell: '116,"Frostbolt",16' });
  const [gained, renewed, lost] = [
    aura('APPLIED', mage, mage),
    aura('REFRESH', mage, mage),
    aura('REMOVED', mage, mage),
  ];

  /** Tells when each buff was used or lost, in seconds. */
  function run(proc: ProcCheck, events: readonly string[]) {
    const finding = runCheck(proc, inventRaid(events));
    const moments = finding?.moments?.map(({ time, from, isGood }) => [
      ...[from / 1000, time / 1000, isGood ? 'used' : 'lost'],
    ]);
    return finding && { done: finding.done, possible: finding.possible, moments };
  }

  function check(...events: string[]) {
    return run(PROC, events);
  }

  /** The buff stays after a cast. */
  function checkKept(...events: string[]) {
    return run({ ...PROC, isKept: true }, events);
  }

  it('tells which buffs were used before they ended', () => {
    const found = check(
      // The log has the end a moment after the cast.
      ...[after(10, gained), after(12, frostbolt), after(12.05, lost)],
      ...[after(20, gained), after(35, lost)],
    );
    expect(found).toEqual({
      done: 1,
      possible: 2,
      moments: [
        [10, 12.05, 'used'],
        [20, 35, 'lost'],
      ],
    });
  });

  it('has a lost buff for each one that came too early', () => {
    const found = check(
      after(10, gained),
      after(14, renewed),
      after(18, frostbolt),
      after(18, lost),
    );
    expect(found?.moments).toEqual([
      [10, 14, 'lost'],
      [14, 18, 'used'],
    ]);
  });

  it('does not take a cast after the end for a use', () => {
    expect(check(after(10, gained), after(12, lost), after(12.1, frostbolt))?.done).toBe(1);
    expect(check(after(10, gained), after(12, lost), after(12.2, frostbolt))?.done).toBe(0);
  });

  it('waits for the first bolt of a channel whose start the log does not have', () => {
    const missiles: ProcCheck = { ...PROC, usedBy: { name: 'Arcane Missiles', ids: [10274] } };
    const bolt = cast(mage, {}, { spell: '10274,"Arcane Missiles",64' });
    const channel = [after(10, gained), after(12, lost)];
    expect(run(missiles, [...channel, after(13, bolt)])?.done).toBe(1);
    expect(run(missiles, [...channel, after(14, bolt)])?.done).toBe(0);
  });

  it('counts a buff that stays once, with the first cast that started meanwhile', () => {
    const buff = [after(10, gained), after(20, renewed), after(35, lost)];
    const casts = [
      // This one starts too early for it, and the next one in time.
      ...[after(9, castStart(mage)), after(12, frostbolt)],
      ...[after(14, castStart(mage)), after(16, frostbolt), after(30, frostbolt)],
    ];
    expect(checkKept(...buff, ...casts)).toEqual({
      done: 1,
      possible: 1,
      moments: [[10, 16, 'used']],
    });
    const late = [after(34, castStart(mage)), after(36, frostbolt)];
    expect(checkKept(...buff, ...late)?.moments).toEqual([[10, 36, 'used']]);
    expect(checkKept(...buff, ...casts.slice(0, 2))?.moments).toEqual([[10, 35, 'lost']]);
    expect(checkKept(...buff, after(36, frostbolt))?.moments).toEqual([[10, 35, 'lost']]);
  });

  it('does not count a buff that the end of the fight or a death cut off', () => {
    expect(check(after(50, gained))).toBeUndefined();
    expect(check(after(50, gained), after(55, death(mage)), after(55.05, lost))).toBeUndefined();
    expect(check(after(1, frostbolt))).toBeUndefined();
    expect(checkKept(after(50, gained))).toBeUndefined();
    expect(checkKept(after(50, gained), after(52, frostbolt))?.done).toBe(1);
  });
});

describe('checkRenewals', () => {
  const RENEWAL: RenewalCheck = {
    kind: 'renewal',
    aura: SUNDER_ARMOR,
    duration: { seconds: 18, talents: [{ node: 7, seconds: [-4] }] },
    rest: 3,
    advice: 'Wait.',
  };
  const [start, again] = [debuff('APPLIED', mage, boss), debuff('REFRESH', mage, boss)];

  it('tells how often too much was left of something', () => {
    const events = [after(0, start), after(14.9, again), after(30, again), after(48, again)];
    const finding = runCheck(RENEWAL, inventRaid(events));
    expect(finding).toMatchObject({ value: 0.25, done: 1, possible: 4 });
    expect(finding?.moments?.map(({ time, isGood }) => [time / 1000, isGood])).toEqual([
      [0, true],
      [14.9, false],
      [30, true],
      [48, true],
    ]);
  });

  it('has nothing to tell if the player never cast it', () => {
    expect(runCheck(RENEWAL, inventRaid([after(1, cast(mage))]))).toBeUndefined();
  });
});
