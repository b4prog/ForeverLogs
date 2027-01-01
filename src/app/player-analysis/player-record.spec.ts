import {
  aura,
  BOSS,
  cast,
  castStart,
  combatantInfo,
  death,
  debuff,
  hit,
  MAGE,
  melee,
  meleeLanded,
  unit,
  WARLOCK,
  WOLF,
} from '../combat-log/testing/invented-log';
import {
  findFighting,
  findSpell,
  findUses,
  limitToMelee,
  measureDuration,
  recordPlayer,
} from './player-record';
import type { Spec } from './spec';
import { after, inSeconds, inventRaid } from './testing/invented-raid';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
const FROSTBOLT = { name: 'Frostbolt', ids: [116, 205, 837] };

/** The mage casts a rank of Frostbolt, whose name is in another language. */
function bolt(second: number, id: number, source = mage): string {
  return after(second, cast(source, {}, { spell: `${id.toString()},"Frostblitz",16` }));
}

describe('recordPlayer', () => {
  const SPEC: Spec = {
    playerClass: 'Mage',
    tree: 'Frost',
    role: 'damage',
    isMelee: false,
    checks: [],
  };

  it('has what the player cast, had and gave', () => {
    const wolf = unit(WOLF, '0x1112');
    const raid = inventRaid([
      ...[bolt(1, 116), bolt(2, 205, warlock), after(2, cast(wolf, { owner: MAGE }))],
      ...[after(3, aura('APPLIED', warlock, mage)), after(4, aura('APPLIED', mage, warlock))],
      ...[after(5, debuff('APPLIED', mage, boss)), after(6, debuff('APPLIED', warlock, boss))],
      ...[after(7, aura('APPLIED', mage, mage, 901)), after(8, aura('APPLIED', warlock, wolf))],
    ]);
    const { casts, auras, given } = recordPlayer(raid, MAGE);
    expect(casts.map(({ time }) => time)).toEqual([1000]);
    expect(auras.map(({ from }) => from)).toEqual([3000, 7000]);
    expect(given.map(({ from }) => from)).toEqual([4000, 5000, 7000]);
  });

  it('leaves out what a priest cast as a spirit, but not what the log has around it', () => {
    const spirit = { health: 1000, power: '0,500,500,0' };
    const raid = inventRaid([
      ...[after(0, combatantInfo(MAGE, 1487)), bolt(5, 116), after(9, castStart(mage))],
      ...[after(10, cast(mage)), after(10, death(mage)), after(12, castStart(mage))],
      ...[after(14, cast(mage, spirit)), after(15, castStart(mage)), after(25, death(mage))],
      // The log shows only at the end of this cast that the priest is back.
      ...[
        after(38, castStart(mage)),
        after(40, cast(mage, { health: 300 }, { spell: '116,"Frostbolt",16' })),
      ],
    ]);
    const { casts, lives } = recordPlayer(raid, MAGE);
    expect(lives.map(({ start, end }) => [start, end])).toEqual([
      [0, 10_000],
      [40_000, 60_000],
    ]);
    expect(casts.map(({ from, time }) => [from, time])).toEqual([
      [5000, 5000],
      [9000, 9000],
      [10_000, 10_000],
      [38_000, 40_000],
    ]);
  });

  it('has the points in each talent', () => {
    const talents = [
      [901, 5],
      [902, 1],
    ] as const;
    const raid = inventRaid([after(0, combatantInfo(MAGE, 1482, [], MAGE, { talents }))]);
    expect([...recordPlayer(raid, MAGE).talents]).toEqual(talents);
    expect(recordPlayer(raid, WARLOCK).talents.size).toBe(0);
  });

  it('only counts the time in which the player was alive and had an enemy', () => {
    const raid = inventRaid([
      ...[after(10, death(mage)), after(30, cast(mage))],
      ...[after(40, melee(warlock, boss)), after(45, melee(warlock, boss))],
    ]);
    expect(inSeconds(recordPlayer(raid, MAGE, SPEC).active)).toEqual([
      [0, 10],
      [30, 60],
    ]);
    const close = recordPlayer(raid, MAGE, { ...SPEC, isMelee: true });
    expect(inSeconds(close.active)).toEqual([[40, 45.001]]);
  });

  it('only counts the time in the form of the role, if the player ever had it', () => {
    const form = { name: 'Ice Form', ids: [10157] };
    const events = [after(10, aura('APPLIED', mage, mage)), after(25, aura('REMOVED', mage, mage))];
    const { active } = recordPlayer(inventRaid(events), MAGE, { ...SPEC, form });
    expect(inSeconds(active)).toEqual([[10, 25]]);
    const other = recordPlayer(inventRaid([after(1, cast(mage))]), MAGE, { ...SPEC, form });
    expect(inSeconds(other.active)).toEqual([[0, 60]]);
  });

  it('knows when enemies attacked the player while the raid could hurt them', () => {
    const attacks = [10, 14, 18, 40].map((second) => after(second, meleeLanded(boss, mage)));
    const fighting = [12, 17, 22].map((second) => after(second, hit(warlock, boss)));
    const { attacked } = recordPlayer(inventRaid(attacks, { fighting }), MAGE);
    expect(inSeconds(attacked)).toEqual([[12, 18.001]]);
  });

  it('has nothing about a player who is not in the fight', () => {
    const record = recordPlayer(inventRaid([]), MAGE);
    expect([record.casts, record.lives, record.active]).toEqual([[], [], []]);
  });
});

describe('limitToMelee', () => {
  it('leaves out the time without an enemy that a melee weapon could hit', () => {
    const attacks = [10, 14, 18].map((second) => after(second, meleeLanded(boss, mage)));
    const swings = [12, 17, 22].map((second) => after(second, melee(warlock, boss)));
    const record = recordPlayer(inventRaid([...attacks, ...swings, after(1, cast(mage))]), MAGE);
    expect(inSeconds(record.active)).toEqual([[0, 60]]);
    expect(inSeconds(record.attacked)).toEqual([[10, 18.001]]);
    const close = limitToMelee(record);
    expect(inSeconds(close.active)).toEqual([[12, 22.001]]);
    expect(inSeconds(close.attacked)).toEqual([[12, 18.001]]);
    expect(close.casts).toBe(record.casts);
  });
});

describe('findFighting', () => {
  it('does not depend on the form of the player', () => {
    const form = { name: 'Ice Form', ids: [10157] };
    const spec: Spec = {
      ...{ playerClass: 'Mage', tree: 'Frost', role: 'damage', isMelee: false },
      ...{ checks: [], form },
    };
    const raid = inventRaid([after(10, aura('APPLIED', mage, mage)), after(30, death(mage))]);
    expect(inSeconds(findFighting(raid, MAGE, spec))).toEqual([[0, 30]]);
    expect(inSeconds(recordPlayer(raid, MAGE, spec).active)).toEqual([[10, 30]]);
    expect(findFighting(raid, WARLOCK, { ...spec, isMelee: true })).toEqual([]);
  });
});

describe('findUses', () => {
  it('finds all ranks, but not what the player stopped', () => {
    const events = [bolt(1, 116), bolt(2, 837), bolt(3, 901), after(4, castStart(mage))];
    const record = recordPlayer(
      inventRaid([...events, after(6, castStart(mage)), bolt(8, 116)]),
      MAGE,
    );
    expect(findUses(record, FROSTBOLT).map(({ time }) => time / 1000)).toEqual([1, 2, 8]);
  });
});

describe('findSpell', () => {
  it('takes the rank that the player used most', () => {
    const raid = inventRaid([bolt(1, 837), bolt(2, 116), bolt(3, 116), bolt(4, 205, warlock)]);
    expect(findSpell(recordPlayer(raid, MAGE), FROSTBOLT)?.id).toBe(116);
  });

  it('takes the one of somebody else if the player never used it', () => {
    const raid = inventRaid([bolt(1, 901), bolt(2, 116, warlock), bolt(3, 205, warlock)]);
    const record = recordPlayer(raid, MAGE);
    expect(findSpell(record, FROSTBOLT)).toEqual({ id: 205, name: 'Frostblitz', school: 16 });
    expect(findSpell(record, { name: 'Blizzard', ids: [10] })).toBeUndefined();
  });
});

describe('measureDuration', () => {
  const COOLDOWN = {
    seconds: 10,
    talents: [
      { node: 901, seconds: [-0.5, -1.1] },
      { node: 902, seconds: [2] },
    ],
  };

  it.each([
    [10_000, []],
    [9500, [[901, 1]]],
    [8900, [[901, 2]]],
    [
      10_900,
      [
        [901, 2],
        [902, 1],
      ],
    ],
  ] as const)('gives %i milliseconds with the talents %j', (duration, talents) => {
    const raid = inventRaid([after(0, combatantInfo(MAGE, 1482, [], MAGE, { talents }))]);
    expect(measureDuration(recordPlayer(raid, MAGE), COOLDOWN)).toBe(duration);
  });
});
