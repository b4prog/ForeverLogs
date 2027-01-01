import {
  aura,
  BOSS,
  cast,
  castStart,
  combatantInfo,
  death,
  debuff,
  hit,
  interrupt,
  MAGE,
  melee,
  meleeLanded,
  NOBODY,
  unit,
  WARLOCK,
  WOLF,
} from '../combat-log/testing/invented-log';
import type { AttackingCheck, Check, TimingCheck, UseCheck } from './check';
import { countPossible } from './check-casts';
import { after, inSeconds, inventRaid, runCheck } from './testing/invented-raid';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

const FIRE_BLAST = '2136,"Fire Blast",4';
const FROSTBOLT = '116,"Frostbolt",16';
const AUTO_SHOT = '75,"Auto Shot",1';
const ADVICE = { advice: 'Use it.' };

/** The mage finishes a spell, a number of seconds after the pull. */
function finish(second: number, spell = FIRE_BLAST, target = NOBODY): string {
  return after(second, cast(mage, {}, { spell, target }));
}

/** Gives the same event every few seconds, from one second to another one. */
function repeat(from: number, to: number, pause: number, fields: string): string[] {
  const count = Math.floor((to - from) / pause) + 1;
  return Array.from({ length: count }, (_, index) => after(from + index * pause, fields));
}

describe('checkUses', () => {
  const USE: UseCheck = {
    kind: 'use',
    ability: { name: 'Fire Blast', ids: [2136, 2137] },
    cooldown: { seconds: 12, talents: [{ node: 7, seconds: [-1, -2] }] },
    ...ADVICE,
  };

  function check(changes: Partial<UseCheck>, ...events: string[]) {
    return runCheck({ ...USE, ...changes }, inventRaid(events));
  }

  it('compares the uses with how often the player could have used it', () => {
    const finding = check({}, finish(3), finish(15, '2137,"Fire Blast",4'), finish(40));
    // At 0, 12, 24, 36 and 48 seconds.
    expect(finding).toMatchObject({ value: 0.6, done: 3, possible: 5, rating: 'fair' });
    expect(inSeconds(finding?.periods)).toEqual([
      [3, 15],
      [15, 27],
      [40, 52],
    ]);
    expect(finding?.moments?.map(({ time }) => time / 1000)).toEqual([3, 15, 40]);
  });

  it('does not ask for a use right before the end', () => {
    expect(inSeconds(check({}, finish(3))?.time)).toEqual([[0, 57]]);
    const slow = check({ cooldown: { seconds: 60 } }, finish(3));
    expect(slow).toMatchObject({ possible: 1, rating: 'good' });
    expect(inSeconds(slow?.time)).toEqual([[0, 50]]);
  });

  it('knows the talents of the player', () => {
    const talents = [[7, 2]] as const;
    const info = after(0, combatantInfo(MAGE, 1482, [], MAGE, { talents }));
    // Every 10 seconds.
    expect(check({}, info, finish(3))?.possible).toBe(6);
  });

  it('counts each use, also if it was ready again earlier', () => {
    const finding = check({ cooldown: { seconds: 40 } }, finish(3), finish(5), finish(7));
    expect(finding).toMatchObject({ value: 1, done: 3, possible: 3 });
    expect(inSeconds(finding?.periods)).toEqual([
      [3, 5],
      [5, 7],
      [7, 47],
    ]);
  });

  it('only counts the time in which the boss has little health', () => {
    const fighting = [
      ...repeat(0, 25, 5, hit(warlock, boss, { health: 200 })),
      ...repeat(30, 60, 5, hit(warlock, boss, { health: 190 })),
    ];
    const finding = runCheck({ ...USE, below: 0.2 }, inventRaid([finish(42)], { fighting }));
    expect(finding).toMatchObject({ done: 1, possible: 3 });
    expect(inSeconds(finding?.time)).toEqual([[30, 57]]);
    // Here, the boss always has more.
    expect(check({ below: 0.2 }, finish(42))?.possible).toBe(1);
    expect(check({ below: 0.2 }, after(1, cast(mage)))).toBeUndefined();
  });

  it('can only count the time in which enemies attack the player', () => {
    const attacks = [
      ...repeat(10, 20, 2, meleeLanded(boss, mage)),
      ...repeat(24, 40, 2, meleeLanded(boss, warlock)),
    ];
    const finding = check({ whileAttacked: true }, ...attacks, finish(12));
    expect(finding?.possible).toBe(1);
    expect(inSeconds(finding?.time)).toEqual([[10, 17.001]]);
  });

  it('does not count the time of a dead player', () => {
    const finding = check({}, finish(3), after(20, death(mage)));
    expect(finding?.possible).toBe(2);
    expect(inSeconds(finding?.time)).toEqual([[0, 17]]);
  });

  it('is not strict with somebody who had a single chance', () => {
    const slow = { cooldown: { seconds: 60 } };
    expect(check(slow, after(1, cast(mage)))).toMatchObject({ value: 0, rating: 'fair' });
    expect(check({}, after(1, cast(mage)))).toMatchObject({ value: 0, rating: 'poor' });
  });
});

describe('countPossible', () => {
  it.each([
    [1, [[0, 9]]],
    [2, [[0, 10]]],
    [2, [[0, 19]]],
    // It is only ready again in the middle of the second time.
    [
      2,
      [
        [0, 5],
        [8, 15],
      ],
    ],
    // It is not ready before this time is over.
    [
      1,
      [
        [0, 5],
        [6, 9],
      ],
    ],
    [0, []],
  ])('counts %i uses with a cooldown of 10 in %j', (count, times) => {
    const periods = times.map(([from = 0, to = 0]) => ({ from, to }));
    expect(countPossible(periods, 10)).toBe(count);
  });
});

describe('checkTiming', () => {
  const TIMING: TimingCheck = {
    kind: 'timing',
    ability: { name: 'Frostbolt', ids: [116] },
    when: [],
    ...ADVICE,
  };

  /** Tells at which seconds the casts came, and whether each came at the right moment. */
  function check(when: TimingCheck['when'], ...events: string[]) {
    const finding = runCheck({ ...TIMING, when }, inventRaid(events));
    return finding?.moments?.map(({ time, isGood }) => [time / 1000, isGood]);
  }

  it('wants a buff when the cast starts', () => {
    const buff = { name: 'Arcane Intellect', ids: [10157] };
    const events = [
      ...[after(10, aura('APPLIED', mage, mage)), after(20, aura('REMOVED', mage, mage))],
      ...[after(8, castStart(mage)), finish(11, FROSTBOLT)],
      // This one uses the buff, which ends at the same time.
      ...[after(20, castStart(mage)), finish(23, FROSTBOLT)],
    ];
    expect(check([{ kind: 'buff', aura: buff }], ...events)).toEqual([
      [11, false],
      [23, true],
    ]);
  });

  it('wants enough stacks of something on the target when the cast ends', () => {
    const armor = { name: 'Sunder Armor', ids: [11597] };
    const events = [
      after(10, debuff('APPLIED', mage, boss)),
      after(20, debuff('APPLIED_DOSE', mage, boss, 2)),
      ...[finish(15, FROSTBOLT, boss), finish(30, FROSTBOLT)],
      ...[after(19, castStart(mage)), finish(22, FROSTBOLT, boss)],
    ];
    expect(check([{ kind: 'target', aura: armor, stacks: 2 }], ...events)).toEqual([
      [15, false],
      [22, true],
      [30, false],
    ]);
  });

  it('takes whom a spell for an area hit, because the log has no target of it', () => {
    const armor = { name: 'Sunder Armor', ids: [11597] };
    const wound = hit(mage, boss, {}, { spell: FROSTBOLT });
    const events = [
      ...[after(10, debuff('APPLIED', mage, boss)), after(20, debuff('REMOVED', mage, boss))],
      ...[finish(12, FROSTBOLT), after(12, wound)],
      // This one hit nobody, and the next ones hit something without the debuff.
      ...[finish(14, FROSTBOLT), after(15, wound), finish(16, FROSTBOLT)],
      ...[after(16, hit(mage, warlock, {}, { spell: FROSTBOLT }))],
      ...[finish(25, FROSTBOLT), after(25, wound)],
      // Somebody else, or another spell.
      ...[finish(18, FROSTBOLT), after(18, hit(warlock, boss, {}, { spell: FROSTBOLT }))],
      ...[after(18, hit(mage, boss, {}, { spell: FIRE_BLAST }))],
    ];
    expect(check([{ kind: 'target', aura: armor }], ...events)).toEqual([
      [12, true],
      [14, false],
      [16, false],
      [18, false],
      [25, false],
    ]);
  });

  it('also finds what is on the player, if that is the target', () => {
    const intellect = { name: 'Arcane Intellect', ids: [10157] };
    const events = [
      after(5, aura('APPLIED', mage, mage)),
      ...[finish(10, FROSTBOLT, mage), finish(15, FROSTBOLT, warlock)],
    ];
    expect(check([{ kind: 'target', aura: intellect }], ...events)).toEqual([
      [10, true],
      [15, false],
    ]);
  });

  it('wants enough combo points', () => {
    const useOf = (points: number) =>
      cast(mage, { power: `3|4,60|5,100|5,35|${points.toString()}` }, { spell: FROSTBOLT });
    const events = [after(10, useOf(4)), after(20, useOf(3)), finish(30, FROSTBOLT)];
    expect(check([{ kind: 'comboPoints', points: 4 }], ...events)).toEqual([
      [10, true],
      [20, false],
      [30, false],
    ]);
  });

  it('is content with one of several reasons', () => {
    const buff = { name: 'Arcane Intellect', ids: [10157] };
    const reasons = [
      { kind: 'buff', aura: buff },
      { kind: 'comboPoints', points: 1 },
    ] as const;
    const events = [after(10, aura('APPLIED', mage, mage)), finish(5, FROSTBOLT)];
    expect(check(reasons, ...events, finish(15, FROSTBOLT))).toEqual([
      [5, false],
      [15, true],
    ]);
  });

  it('has nothing to tell without any cast', () => {
    expect(check([], finish(5))).toBeUndefined();
  });
});

describe('checkCasting', () => {
  const CASTING: Check = { kind: 'casting', ...ADVICE };

  function check(...events: string[]) {
    return inSeconds(runCheck(CASTING, inventRaid(events))?.periods);
  }

  it('counts the time of a cast, and at least the time before the next one can start', () => {
    const events = [after(10, castStart(mage)), finish(13, FROSTBOLT), finish(20)];
    expect(check(...events)).toEqual([
      [10, 13],
      [20, 21.5],
    ]);
  });

  it('leaves out stopped casts, the shots of the weapon, and buffs that look like casts', () => {
    const events = [
      ...[after(10, castStart(mage)), after(14, castStart(mage)), finish(17, FROSTBOLT)],
      ...[finish(30, AUTO_SHOT), finish(35, '400589,"Missile Barrage",64')],
    ];
    expect(check(...events)).toEqual([[14, 17]]);
  });

  it('counts a channel until its last bolt', () => {
    const missiles = [10, 11, 12, 13].map((second) => finish(second, '10274,"Arcane Missiles",64'));
    expect(check(...missiles)).toEqual([[10, 13]]);
  });

  it('counts a channel on the ground until its end or the next cast', () => {
    const blizzard = '10187,"Blizzard",16';
    expect(check(finish(10, blizzard), finish(30, blizzard), finish(35))).toEqual([
      [10, 18],
      [30, 36.5],
    ]);
  });

  it('counts a cast and a channel until an enemy interrupts it', () => {
    const blizzard = '10187,"Blizzard",16';
    const events = [
      ...[after(10, castStart(mage)), after(12, interrupt(boss, mage))],
      ...[finish(20, blizzard), after(23, interrupt(boss, mage, blizzard))],
      // The player can cast something else at once, but not after the start of a channel.
      ...[after(30, castStart(mage)), after(30.5, interrupt(boss, mage))],
      ...[finish(40, blizzard), after(40.5, interrupt(boss, mage, blizzard))],
    ];
    expect(check(...events)).toEqual([
      [10, 12],
      [20, 23],
      [30, 30.5],
      [40, 41.5],
    ]);
  });

  it('counts a channel until its aura ends, such as when an enemy interrupts it', () => {
    const mindFlay = '18807,"Mind Flay",32';
    const events = [
      ...[finish(10, mindFlay, boss), after(10, aura('APPLIED', mage, boss, 18807))],
      ...[
        after(12, aura('REMOVED', mage, boss, 18807)),
        after(12, interrupt(boss, mage, mindFlay)),
      ],
    ];
    expect(check(...events)).toEqual([[10, 12]]);
  });

  it('does not count the time until an interrupt if the log misses the start of the cast', () => {
    const late = after(22, interrupt(boss, mage));
    expect(check(finish(10, FROSTBOLT), late)).toEqual([[10, 11.5]]);
    // The mage stopped this one before. It takes four seconds at most.
    expect(check(after(10, castStart(mage)), late)).toEqual([[10, 14]]);
  });

  it('tells nothing about a player who was only alive for a moment', () => {
    expect(check(finish(3), after(9, death(mage)))).toBeUndefined();
  });
});

describe('checkStoppedCasts', () => {
  const STOPPED: Check = { kind: 'stoppedCasts', ...ADVICE };

  it('counts the casts that the player stopped, but not those that an enemy did', () => {
    const events = [
      ...[after(5, castStart(mage)), finish(8, FROSTBOLT)],
      ...[after(10, castStart(mage)), after(12, castStart(mage)), finish(15, FROSTBOLT)],
      ...[after(20, castStart(mage)), after(21, interrupt(boss, mage))],
      // This one takes no time, so nobody can stop it.
      finish(30),
    ];
    const finding = runCheck(STOPPED, inventRaid(events));
    expect(finding).toMatchObject({ value: 0.25, done: 1, possible: 4 });
    const moments = finding?.moments?.map(({ from, isGood }) => [from / 1000, isGood]);
    expect(moments).toEqual([
      [5, true],
      [10, false],
      [12, true],
      [20, true],
    ]);
  });

  it('does not blame the player for a death or for the end of the try', () => {
    const starts = [5, 10, 59].map((second) => after(second, castStart(mage)));
    const back = [after(12, death(mage)), after(50, cast(mage, { health: 300 }))];
    const finding = runCheck(STOPPED, inventRaid([...starts, ...back]));
    expect(finding).toMatchObject({ done: 1, possible: 1 });
    // Nobody casts for so long. So the mage had stopped before.
    const late = inventRaid([after(5, castStart(mage)), after(12, death(mage))]);
    expect(runCheck(STOPPED, late)).toMatchObject({ done: 1, possible: 1 });
  });

  it('knows which spells take longer', () => {
    const stops = (spell: string, end: number) => {
      const start = after(5, castStart(mage, spell));
      return runCheck(STOPPED, inventRaid([start, after(end, death(mage))]))?.done;
    };
    const [pyroblast, soulFire] = ['18809,"Pyroblast",4', '17924,"Soul Fire",4'];
    expect([stops(pyroblast, 11.5), stops(soulFire, 11.5)]).toEqual([undefined, undefined]);
    expect([stops(pyroblast, 11.6), stops(FROSTBOLT, 11.5)]).toEqual([1, 1]);
  });

  it('still counts a cast that the player finished right before dying', () => {
    const events = [after(8, castStart(mage)), finish(11, FROSTBOLT), after(12, death(mage))];
    expect(runCheck(STOPPED, inventRaid(events))).toMatchObject({ done: 0, possible: 1 });
  });

  it('knows that Auto Shot goes on during a cast that a death cuts off', () => {
    const events = [after(10, castStart(mage)), finish(11, AUTO_SHOT), after(12, death(mage))];
    expect(runCheck(STOPPED, inventRaid(events))).toBeUndefined();
  });

  it('has nothing to tell if every cast took no time', () => {
    expect(runCheck(STOPPED, inventRaid([finish(5)]))).toBeUndefined();
  });
});

describe('checkAttacking', () => {
  const SWINGING: AttackingCheck = { kind: 'attacking', ...ADVICE };
  const SHOOTING: AttackingCheck = { ...SWINGING, isShooting: true };

  function check(attacking: AttackingCheck, ...events: string[]) {
    return inSeconds(runCheck(attacking, inventRaid(events))?.periods);
  }

  it('finds the pauses that are longer than those between two swings', () => {
    const swings = [
      ...repeat(0, 20, 2, melee(mage, boss)),
      after(30, `SWING_MISSED,${mage},${boss},DODGE,nil`),
      // Heroic Strike takes the place of a swing.
      after(32, hit(mage, boss, {}, { spell: '25286,"Heroic Strike",1' })),
      after(40, hit(mage, boss, {}, { spell: FIRE_BLAST })),
    ];
    expect(check(SWINGING, ...swings)).toEqual([
      [0, 23],
      [30, 35],
    ]);
  });

  it('waits for a cast before the next shot', () => {
    const shots = [
      ...repeat(0, 20, 2, cast(mage, {}, { spell: AUTO_SHOT })),
      ...[after(22, castStart(mage)), finish(25, FROSTBOLT)],
      ...repeat(26, 30, 2, cast(mage, {}, { spell: AUTO_SHOT })),
    ];
    expect(check(SHOOTING, ...shots)).toEqual([[0, 33]]);
    expect(check(SWINGING, ...shots)).toBeUndefined();
  });

  it('tells nothing about somebody who hardly swung', () => {
    expect(check(SWINGING, ...repeat(0, 16, 2, melee(mage, boss)))).toBeUndefined();
  });

  it('only counts the time with an enemy in reach for those who fight next to it', () => {
    const swings = repeat(0, 20, 2, melee(mage, boss));
    const raid = inventRaid(swings);
    // The warlock still hits the boss from afar.
    expect(runCheck(SWINGING, raid)?.value).toBeCloseTo(23 / 60);
    expect(runCheck(SWINGING, raid, { isMelee: true })?.value).toBe(1);
  });
});

describe('checkPet', () => {
  const PET: Check = { kind: 'pet', ...ADVICE };
  const wolf = unit(WOLF, '0x1112');

  it('finds when the pet of the player attacked', () => {
    const events = [
      after(0, cast(wolf, { owner: MAGE })),
      ...repeat(0, 20, 2, hit(wolf, boss)),
      after(1, cast(mage)),
    ];
    const finding = runCheck(PET, inventRaid(events));
    expect(inSeconds(finding?.periods)).toEqual([[0, 26]]);
    expect(finding?.value).toBeCloseTo(26 / 60);
  });

  it('does not count what the player or a totem did', () => {
    const totem = unit('Creature-0-5001-3052-41-2523-00004D5E72', '0x2112');
    const events = [
      ...repeat(0, 20, 2, hit(mage, boss)),
      after(20, cast(totem, { owner: MAGE })),
      ...repeat(21, 40, 2, hit(totem, boss)),
    ];
    expect(runCheck(PET, inventRaid(events))).toMatchObject({ value: 0, rating: 'poor' });
  });
});
