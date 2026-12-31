import type { Life, Track } from '../../combat-log/track';
import type { MechanicHit, Occurrence } from '../find-occurrences';
import type { PlayerHit } from '../find-player-hits';
import type { MechanicArea, Signal } from '../mechanic';
import { findTargets, hasOldDirection, measureEdge, measureFit, type Target } from './measure-area';

const [FROST_NOVA, ICE_BURST] = [901, 902];
const [BOSS, MAGE, WARLOCK, PRIEST] = ['Creature-1', 'Player-1', 'Player-2', 'Player-3'];
const CIRCLE: MechanicArea = { kind: 'circle', radius: 10 };

describe('findTargets', () => {
  /** A unit that stands there for 60 seconds. The log tells it this often, or never without a place. */
  function stand(
    guid: string,
    place?: { x: number; y: number },
    changes: Partial<Life> = {},
    count = 13,
  ) {
    const samples = Array.from({ length: place ? count : 0 }, (_, index) => ({
      ...{ time: (index * 60_000) / count, x: 0, y: 0, facing: 0, health: 1, maxHealth: 1 },
      ...place,
    }));
    const life = { start: 0, end: 60_000, hasDied: false, samples, ...changes };
    const role = guid.startsWith('Player') ? 'player' : 'boss';
    return { guid, role, lives: [life] } satisfies Track;
  }

  function hit(time: number, player: string, id = FROST_NOVA): MechanicHit {
    const spell = { id, name: 'Frost Nova', school: 16 };
    return { time, player, spell, isAvoidable: false, isMissed: false };
  }

  function unit(guid: string) {
    return { guid, name: 'Somebody', flags: 0, raidFlags: 0 };
  }

  /** The boss does it from second 10 to second 20. */
  function occur(hits: MechanicHit[], changes: Partial<Occurrence> = {}): Occurrence {
    return {
      ...{ mechanic: { name: 'Frost Nova' }, spell: { id: FROST_NOVA, name: '', school: 16 } },
      ...{ from: 10_000, activeFrom: 10_000, to: 20_000, unit: unit(BOSS) },
      ...{ stacks: [], hits, isStopped: false },
      ...changes,
    };
  }

  function summarize(targets: Target[]) {
    return targets.map(({ distance, isHit }) => [distance, isHit]);
  }

  it('looks at everybody each time that it hits somebody', () => {
    const tracks = [
      stand(BOSS, { x: 100, y: 50 }),
      stand(MAGE, { x: 103, y: 54 }),
      stand(WARLOCK, { x: 100, y: 70 }),
    ];
    const hits = [hit(11_000, MAGE), hit(14_000, MAGE)];
    expect(summarize(findTargets(tracks, occur(hits), CIRCLE))).toEqual([
      [5, true],
      [5, true],
      [20, false],
      [20, false],
    ]);
  });

  it.each([
    ['in front of it', 0, 10, 0, 0],
    ['to its left', 0, 0, 10, 90],
    ['to its right', 0, 0, -10, 90],
    ['behind it', 0, -10, 0, 180],
    ['in front of it after it turned to the west', Math.PI / 2, 0, 10, 0],
    ['just past the north', 6.2, 10, 1, 10.5],
  ])('knows that a player is %s', (_, facing, x, y, angle) => {
    const tracks = [stand(BOSS), stand(MAGE, { x, y })];
    const [target] = findTargets(
      tracks,
      occur([hit(11_000, MAGE)], { place: { x: 0, y: 0, facing } }),
      CIRCLE,
    );
    expect(target?.angle).toBeCloseTo(angle, 0);
  });

  it('counts hits soon after each other as one, and hits a moment later as no miss', () => {
    const tracks = [
      stand(BOSS, { x: 0, y: 0 }),
      stand(MAGE, { x: 1, y: 0 }),
      stand(WARLOCK, { x: 2, y: 0 }),
      stand(PRIEST, { x: 30, y: 0 }),
    ];
    const hits = [hit(11_000, MAGE), hit(11_300, MAGE), hit(13_000, WARLOCK)];
    expect(summarize(findTargets(tracks, occur(hits), CIRCLE))).toEqual([
      [1, true],
      [1, true],
      [2, true],
      // The warlock is hit within 2.1 seconds of the first time, and the mage within that of the second.
      [30, false],
      [30, false],
    ]);
  });

  it('leaves out the player in the middle, or not if it is around the caster', () => {
    const tracks = [
      stand(BOSS, { x: 0, y: 0 }),
      stand(MAGE, { x: 6, y: 0 }),
      stand(WARLOCK, { x: 10, y: 0 }),
    ];
    const hits = [hit(11_000, MAGE), hit(11_000, WARLOCK)];
    const bomb = occur(hits, { unit: unit(MAGE), source: unit(BOSS) });
    expect(summarize(findTargets(tracks, bomb, CIRCLE))).toEqual([[4, true]]);
    expect(summarize(findTargets(tracks, bomb, { ...CIRCLE, around: 'caster' }))).toEqual([
      [6, true],
      [10, true],
    ]);
  });

  it('looks at where everybody was when an enemy had cast something at a player', () => {
    /** Walks from one place to the other between the end of the cast and the hit. */
    const walk = (guid: string, x: number, y: number, later: { x: number; y: number }): Track => {
      const track = stand(guid);
      const look = { facing: 0, health: 1, maxHealth: 1 };
      const samples = [
        { time: 0, x, y, ...look },
        { time: 10_000, x, y, ...look },
        { time: 11_000, ...later, ...look },
      ];
      return { ...track, lives: [{ start: 0, end: 12_000, hasDied: false, samples }] };
    };
    const tracks = [
      stand(BOSS, { x: 0, y: 0 }),
      walk(MAGE, 40, 0, { x: 47, y: 0 }),
      walk(WARLOCK, 43, 4, { x: 30, y: 0 }),
      walk(PRIEST, 60, 0, { x: 47, y: 1 }),
    ];
    const signal: Signal = { kind: 'cast', spells: [FROST_NOVA] };
    const orb = occur([hit(11_000, MAGE), hit(11_000, WARLOCK)], {
      ...{ mechanic: { name: 'Frost Orb', signal }, target: unit(MAGE) },
      place: { x: 0, y: 0, facing: 0 },
    });
    const area: MechanicArea = { ...CIRCLE, around: 'target' };
    expect(summarize(findTargets(tracks, orb, area))).toEqual([
      [5, true],
      [20, false],
    ]);
    expect(findTargets(tracks, { ...orb, target: undefined }, area)).toEqual([]);
  });

  it('leaves out who was dead when an enemy had cast something at a player, or when it hit', () => {
    /** Dies next to the mage, and comes back to life or not. */
    const die = (guid: string, end: number, ...later: Life[]): Track => {
      const track = stand(guid, { x: 41, y: 0 }, { end, hasDied: true });
      return { ...track, lives: [...track.lives, ...later] };
    };
    const [back] = stand(PRIEST, { x: 60, y: 0 }, { start: 10_500 }).lives;
    const tracks = [
      stand(MAGE, { x: 40, y: 0 }),
      stand(WARLOCK, { x: 43, y: 4 }),
      die(PRIEST, 9000, ...(back ? [back] : [])),
      die('Player-4', 10_500),
    ];
    const signal: Signal = { kind: 'cast', spells: [FROST_NOVA] };
    const orb = occur([hit(11_000, MAGE), hit(11_000, WARLOCK)], {
      ...{ mechanic: { name: 'Frost Orb', signal }, target: unit(MAGE) },
      place: { x: 0, y: 0, facing: 0 },
    });
    expect(summarize(findTargets(tracks, orb, { ...CIRCLE, around: 'target' }))).toEqual([
      [5, true],
    ]);
  });

  it('only looks at the hits that the area is about', () => {
    const tracks = [stand(BOSS, { x: 0, y: 0 }), stand(MAGE, { x: 6, y: 0 })];
    const hits = [hit(11_000, MAGE), hit(15_000, MAGE, ICE_BURST)];
    const area = { ...CIRCLE, hits: [ICE_BURST] };
    expect(findTargets(tracks, occur(hits), area)).toHaveLength(1);
  });

  it('leaves out the hits of a debuff that a cast left', () => {
    const tracks = [stand(BOSS, { x: 0, y: 0 }), stand(MAGE, { x: 6, y: 0 })];
    const signal: Signal = { kind: 'cast', spells: [FROST_NOVA] };
    const nova = occur([hit(10_000, MAGE), hit(13_000, MAGE)], {
      ...{ mechanic: { name: 'Frost Nova', signal }, to: 10_000 },
      place: { x: 0, y: 0, facing: 0 },
    });
    expect(findTargets(tracks, nova, CIRCLE)).toHaveLength(1);
  });

  it('leaves out who is so close to the middle of a cone that the angle tells nothing', () => {
    const tracks = [
      stand(BOSS, { x: 0, y: 0 }),
      stand(MAGE, { x: -4.9, y: 0 }),
      stand(WARLOCK, { x: 5, y: 0 }),
      stand(PRIEST, { x: 0, y: 4 }),
    ];
    const breath = occur([hit(11_000, MAGE), hit(11_000, WARLOCK)]);
    const cone: MechanicArea = { kind: 'cone', angle: 45, reach: 20 };
    expect(summarize(findTargets(tracks, breath, cone))).toEqual([[5, true]]);
    expect(summarize(findTargets(tracks, breath, CIRCLE))).toEqual([
      [4.9, true],
      [5, true],
      [4, false],
    ]);
  });

  it('leaves out the player whom the enemy attacks with a frontal attack', () => {
    const tracks = [
      stand(BOSS, { x: 0, y: 0 }),
      stand(MAGE, { x: 2, y: 0 }),
      stand(WARLOCK, { x: 6, y: 0 }),
      stand(PRIEST, { x: 30, y: 0 }),
    ];
    const hits = [hit(11_000, MAGE), { ...hit(11_000, WARLOCK), isAvoidable: true }];
    const breath = occur(hits, { mechanic: { name: 'Frost Breath', avoidableBy: 'others' } });
    expect(summarize(findTargets(tracks, breath, CIRCLE))).toEqual([
      [6, true],
      [30, false],
    ]);
  });

  it('leaves out the dead, and players whose place the log does not tell', () => {
    const tracks = [
      stand(BOSS, { x: 0, y: 0 }),
      stand(MAGE, { x: 6, y: 0 }),
      stand(WARLOCK, { x: 30, y: 0 }, { end: 9000, hasDied: true }),
      stand(PRIEST),
      // Far too rarely to know where this one was in between.
      stand('Player-4', { x: 30, y: 0 }, {}, 3),
    ];
    expect(summarize(findTargets(tracks, occur([hit(11_000, MAGE)]), CIRCLE))).toEqual([[6, true]]);
  });

  it('leaves out a cast that the log misses, because it also misses who dodged it', () => {
    const tracks = [stand(BOSS, { x: 0, y: 0 }), stand(MAGE, { x: 6, y: 0 })];
    const signal: Signal = { kind: 'cast', spells: [FROST_NOVA] };
    const missed = occur([hit(11_000, MAGE)], { mechanic: { name: 'Frost Nova', signal } });
    const known = { ...missed, place: { x: 0, y: 0, facing: 0 } };
    const count = [known, missed].map((nova) => findTargets(tracks, nova, CIRCLE).length);
    expect(count).toEqual([1, 0]);
  });

  it('knows where a player was at the time of an event, even with nothing else for a while', () => {
    // The log has the mage at 20 and 40 seconds. The place at the start can be that of a later event.
    const tracks = [stand(BOSS, { x: 0, y: 0 }), stand(MAGE, { x: 6, y: 0 }, {}, 3)];
    const count = [0, 19_999, 20_000, 20_001].map(
      (time) => findTargets(tracks, occur([hit(time, MAGE)]), CIRCLE).length,
    );
    expect(count).toEqual([0, 0, 1, 0]);
  });

  it('looks every second at who stands on something on the ground', () => {
    const signal: Signal = { kind: 'ground', spells: [FROST_NOVA] };
    const tracks = [stand(MAGE, { x: 0, y: 3 }), stand(WARLOCK, { x: 0, y: 12 })];
    const pool = occur([hit(13_000, MAGE)], {
      mechanic: { name: 'Ice Pool', signal },
      place: { x: 0, y: 0, facing: 0 },
    });
    const targets = findTargets(tracks, pool, CIRCLE);
    expect(targets.filter(({ isHit }) => isHit)).toHaveLength(1);
    // From 12.1 to 19.1 seconds. Until 15.1, the mage gets hit too soon before.
    expect(targets.filter(({ distance }) => distance === 12)).toHaveLength(8);
    expect(targets.filter(({ distance, isHit }) => distance === 3 && !isHit)).toHaveLength(4);
  });

  it('looks every second at who stands in a pool once that can hurt', () => {
    const signal: Signal = { kind: 'pool', leftBy: 'cast', spells: [FROST_NOVA], delay: 4000 };
    const slush = occur([], {
      ...{ mechanic: { name: 'Slush', signal }, unit: undefined, activeFrom: 14_000 },
      place: { x: 0, y: 0, facing: 0 },
    });
    // From 16.1 to 19.1 seconds.
    const targets = findTargets([stand(MAGE, { x: 0, y: 3 })], slush, CIRCLE);
    expect(summarize(targets)).toEqual(Array.from({ length: 4 }, () => [3, false]));
  });

  describe('for the direction of an enemy', () => {
    /** The enemy looks to the north from here when it casts something, at second 10. */
    const SWEEP = occur([], { place: { x: 0, y: 0, facing: 0 } });

    function attack(time: number, player: string, source = BOSS): PlayerHit {
      return { time, player, source: unit(source), isAvoidable: false, isMissed: false };
    }

    it.each([
      ['in front of it', 10, 0, false],
      ['a bit to its side', 10, 2, false],
      ['to its left', 10, 4, true],
      ['to its right', 10, -4, true],
      ['behind it', -10, 0, true],
      ['so close that the angle tells nothing', -4.9, 0, false],
    ])('knows whether it is old if the enemy attacks a player %s', (_, x, y, isOld) => {
      const tracks = [stand(BOSS, { x: 0, y: 0 }), stand(MAGE, { x, y })];
      expect(hasOldDirection(tracks, SWEEP, [attack(9000, MAGE)])).toBe(isOld);
    });

    it('only looks at the last player whom this enemy attacked in melee before', () => {
      const tracks = [stand(MAGE, { x: 10, y: 0 }), stand(WARLOCK, { x: 0, y: 10 })];
      const others = [attack(9500, WARLOCK, 'Creature-2'), hit(9500, WARLOCK)];
      const hits = [attack(8000, WARLOCK), attack(9000, MAGE), ...others, attack(10_001, WARLOCK)];
      expect(hasOldDirection(tracks, SWEEP, hits)).toBe(false);
      expect(hasOldDirection(tracks, SWEEP, hits.slice(0, 1))).toBe(true);
    });

    it('does not doubt it if the log does not tell whom the enemy attacks, or where it is', () => {
      const tracks = [stand(MAGE, { x: -10, y: 0 }), stand(WARLOCK)];
      expect(hasOldDirection(tracks, SWEEP, [])).toBe(false);
      expect(hasOldDirection(tracks, SWEEP, [attack(9000, WARLOCK)])).toBe(false);
      expect(hasOldDirection(tracks, occur([]), [attack(9000, MAGE)])).toBe(false);
    });
  });

  describe('for a pool that takes a debuff away', () => {
    const CHILL = 903;
    const signal: Signal = { kind: 'pool', leftBy: 'cast', spells: [FROST_NOVA], clears: CHILL };
    /** The mage uses it up at second 20. */
    const SPRING = occur([], {
      ...{ mechanic: { name: 'Warm Spring', signal }, unit: undefined, usedBy: MAGE },
      place: { x: 0, y: 0, facing: 0 },
    });

    /** The player has the chill from when to when, in milliseconds. */
    function freeze(player: string, from: number, to: number): Occurrence {
      const spell = { id: CHILL, name: 'Chill', school: 16 };
      return occur([], { mechanic: { name: 'Chill' }, spell, from, to, unit: unit(player) });
    }

    /** The log has the mage at this time, and 7 seconds before and after. */
    function use(time: number) {
      const track = stand(MAGE, { x: 4, y: 0 });
      const samples = [0, time - 7000, time, time + 7000].map((one) => {
        return { time: one, x: 4, y: 0, facing: 0, health: 1, maxHealth: 1 };
      });
      return { ...track, lives: [{ start: 0, end: 60_000, hasDied: false, samples }] };
    }

    it('knows from the player who used it up how large it is', () => {
      expect(summarize(findTargets([use(20_000)], SPRING, CIRCLE, []))).toEqual([[4, true]]);
    });

    it('leaves out a player whom the log only has a while before or after', () => {
      const count = [19_849, 19_850, 20_150, 20_151].map(
        (time) => findTargets([use(time)], SPRING, CIRCLE, []).length,
      );
      expect(count).toEqual([0, 1, 1, 0]);
    });

    it('compares that player with those who kept the debuff', () => {
      const tracks = [stand(WARLOCK, { x: 9, y: 0 }), stand(PRIEST, { x: 7, y: 0 })];
      const marks = [freeze(WARLOCK, 13_000, 16_000), freeze(MAGE, 0, 20_000)];
      const other = occur([], { from: 0, to: 60_000, unit: unit(PRIEST) });
      // At 13.1, 14.1 and 15.1 seconds. The priest does not have it, but something else.
      expect(summarize(findTargets(tracks, SPRING, CIRCLE, [...marks, other]))).toEqual(
        Array.from({ length: 3 }, () => [9, false]),
      );
    });
  });
});

describe('measureEdge', () => {
  const TARGETS = [
    { distance: 7, angle: 10, isHit: true },
    { distance: 8, angle: 20, isHit: true },
    { distance: 9, angle: 40, isHit: true },
    { distance: 10, angle: 40, isHit: true },
    { distance: 10, angle: 40, isHit: false },
  ];

  it.each<[string, MechanicArea, number]>([
    ['a circle', CIRCLE, 3 / 4],
    ['a circle that is too large', { kind: 'circle', radius: 14 }, 0],
    ['a cone', { kind: 'cone', reach: 10, angle: 45 }, 1 / 2],
    ['a cone that is too long', { kind: 'cone', reach: 14, angle: 45 }, 0],
    ['a cone that is too wide', { kind: 'cone', reach: 10, angle: 60 }, 0],
  ])('tells how many of the hits are close to the edge of %s', (_, area, part) => {
    expect(measureEdge(area, TARGETS)).toBe(part);
  });

  it('is exact, because a tool compares it with a limit', () => {
    const targets = [...Array.from({ length: 18 }, () => 5), 9, 11].map((distance) => ({
      ...{ distance, angle: 0, isHit: true },
    }));
    expect(measureEdge(CIRCLE, targets)).toBe(1 / 20);
  });
});

describe('measureFit', () => {
  const target = (distance: number, angle: number, isHit: boolean) => ({ distance, angle, isHit });
  const TARGETS = [
    target(5, 10, true),
    target(10, 30, true),
    target(11, 0, true),
    target(5, 31, false),
    target(20, 0, false),
  ];

  it.each<[string, MechanicArea, number, number]>([
    ['a circle', CIRCLE, 2 / 3, 1 / 2],
    ['a cone', { kind: 'cone', reach: 10, angle: 30 }, 2 / 3, 1],
    ['a narrow cone', { kind: 'cone', reach: 11, angle: 5 }, 1 / 3, 1],
    ['a cone behind the enemy', { kind: 'cone', reach: 11, angle: 149, isBehind: true }, 0, 1 / 2],
    ['a wide cone there', { kind: 'cone', reach: 11, angle: 170, isBehind: true }, 2 / 3, 1 / 2],
  ])('tells who is inside and outside of %s', (_, area, inside, outside) => {
    expect(measureFit(area, TARGETS)).toEqual({ inside, outside });
  });

  it('proves nothing without anybody', () => {
    expect(measureFit(CIRCLE, [])).toEqual({ inside: 0, outside: 0 });
  });
});
