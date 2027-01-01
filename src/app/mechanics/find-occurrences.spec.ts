import {
  at,
  aura,
  BOSS,
  cast,
  castStart,
  combatantInfo,
  death,
  hit,
  interrupt,
  KILL,
  MAGE,
  NOBODY,
  OTHER_BOSS,
  START,
  unit,
  WARLOCK,
  WOLF,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { findAreaHits, findMiddle, findOccurrences, type Occurrence } from './find-occurrences';
import type { KnownBoss, Mechanic, MechanicArea } from './mechanic';

const [MARK, POOL, BLIZZARD, RAGE, WEB, WINTER] = [901, 902, 903, 904, 905, 906];
const [MARK_HIT, POOL_HIT, BLIZZARD_HIT, RAGE_HIT, HAIL_HIT, WEB_HIT] = [
  911, 912, 913, 914, 915, 916,
];
const FROST_MARK: Mechanic = {
  name: 'Frost Mark',
  signal: { kind: 'aura', on: 'player', spells: [MARK] },
  hits: [MARK, MARK_HIT],
};
const BLIZZARD_SPELL = '903,"Blizzard",16';
const WEB_SPELL = '905,"Ice Web",16';
const WINTER_SPELL = '906,"Long Winter",16';
const ICE_POOL: Mechanic = {
  name: 'Ice Pool',
  signal: { kind: 'ground', spells: [POOL] },
  hits: [POOL_HIT],
  avoidableBy: 'all',
};
const FROST_WARDEN: KnownBoss = {
  name: 'Frost Warden',
  mechanics: [
    { name: 'Hail', hits: [HAIL_HIT] },
    FROST_MARK,
    ICE_POOL,
    {
      name: 'Blizzard',
      signal: { kind: 'cast', spells: [BLIZZARD], lasts: 3000 },
      hits: [BLIZZARD_HIT],
    },
    {
      name: 'Cold Rage',
      signal: { kind: 'aura', on: 'enemy', spells: [RAGE] },
      hits: [RAGE_HIT],
    },
    {
      name: 'Ice Web',
      signal: { kind: 'cast', on: 'player', spells: [WEB], lasts: 3000 },
      hits: [WEB_HIT],
    },
    { name: 'Long Winter', signal: { kind: 'cast', spells: [WINTER], castTime: 15_000 } },
  ],
};
const CIRCLE: MechanicArea = { kind: 'circle', radius: 10 };

describe('findOccurrences', () => {
  const PRIEST = 'Player-5001-0B0B0B0B';
  /** Nobody sees this creature. It only stands on the ground. */
  const PUDDLE = 'Creature-0-5001-3052-41-250009-00004D5E72';
  const [mage, warlock, priest] = [unit(MAGE), unit(WARLOCK), unit(PRIEST)];
  const [boss, queen, puddle] = [unit(BOSS), unit(OTHER_BOSS), unit(PUDDLE)];
  const PULL = [
    at(100, START),
    ...[MAGE, WARLOCK, PRIEST].map((guid) => at(100, combatantInfo(guid, 1482))),
  ];

  /** Finds what happened in a fight that takes 60 seconds and starts at second 100. */
  function find(...lines: string[]): Occurrence[] {
    return read(...PULL, ...lines, at(160, KILL));
  }

  function read(...lines: string[]): Occurrence[] {
    return findOccurrences(readFight(...lines).fight, FROST_WARDEN);
  }

  /** What happened from when to when, in seconds after the pull, and when it hit somebody. */
  function summarize(found: Occurrence[]) {
    return found.map(({ mechanic, from, to, hits }) => [
      mechanic.name,
      from / 1000,
      to / 1000,
      hits.map(({ time }) => time / 1000),
    ]);
  }

  /** The enemy starts the cast 2 seconds before it finishes it. */
  function blizzard(second: number, source = boss, place = {}): string[] {
    const spell = BLIZZARD_SPELL;
    return [at(second - 2, castStart(source, spell)), at(second, cast(source, place, { spell }))];
  }

  function attack(spellId: number, target: string, source = boss): string {
    return hit(source, target, {}, { spell: `${spellId.toString()},"Attack",16` });
  }

  const guid = (value: string) => expect.objectContaining({ guid: value }) as unknown;

  it('follows a mark that leaves something on the ground', () => {
    const found = find(
      at(101, aura('APPLIED', boss, mage, MARK)),
      at(101.8, aura('REFRESH', boss, mage, MARK)),
      at(103, aura('REMOVED', boss, mage, MARK)),
      at(103, aura('APPLIED', puddle, puddle, POOL)),
      at(103, cast(puddle, { x: 40, y: -5, facing: 0 })),
      // It hardly ever moves, and the first place is where it appeared.
      at(104, cast(puddle, { x: 41, y: -5, facing: 0 })),
      at(105, aura('REMOVED', puddle, puddle, POOL)),
    );
    expect(found).toEqual([
      {
        mechanic: FROST_MARK,
        spell: { id: MARK, name: 'Arcane Intellect', school: 64 },
        from: 1000,
        activeFrom: 1000,
        to: 3000,
        unit: guid(MAGE),
        source: guid(BOSS),
        stacks: [expect.objectContaining({ time: 1000, count: 1 })],
        hits: [],
        isStopped: false,
      },
      {
        mechanic: ICE_POOL,
        spell: { id: POOL, name: 'Arcane Intellect', school: 64 },
        from: 3000,
        activeFrom: 3000,
        to: 5000,
        unit: guid(PUDDLE),
        source: guid(PUDDLE),
        place: { x: 40, y: -5, facing: 0 },
        stacks: [expect.objectContaining({ time: 3000, count: 1 })],
        hits: [],
        isStopped: false,
      },
    ]);
  });

  it('has no place for something on the ground if the log never tells where it is', () => {
    const [pool] = find(at(110, aura('APPLIED', puddle, puddle, POOL)));
    expect(pool).toMatchObject({ mechanic: ICE_POOL, from: 10_000 });
    expect(pool?.place).toBeUndefined();
  });

  it('tells where the enemy was first that gave an aura', () => {
    const [mark] = find(
      at(101, aura('APPLIED', puddle, mage, MARK)),
      ...[40, 50].map((x) => at(102, cast(puddle, { x, y: -5, facing: 1 }))),
    );
    expect(mark?.sourcePlace).toEqual({ x: 40, y: -5, facing: 1 });
  });

  it('knows an aura from before the pull, and one that is still there at the end', () => {
    const found = read(
      at(95, aura('APPLIED', boss, mage, MARK)),
      ...PULL,
      at(107, aura('REMOVED', boss, mage, MARK)),
      at(150, aura('APPLIED', boss, boss, RAGE)),
      at(160, KILL),
    );
    expect(summarize(found)).toEqual([
      ['Frost Mark', 0, 7, []],
      ['Cold Rage', 50, 60, []],
    ]);
  });

  it('tells how many stacks an aura had', () => {
    const [mark] = find(
      at(101, aura('APPLIED', boss, mage, MARK)),
      at(102, `${aura('APPLIED_DOSE', boss, mage, MARK)},2`),
    );
    expect(mark?.stacks).toMatchObject([
      { time: 1000, count: 1 },
      { time: 2000, count: 2 },
    ]);
  });

  it('leaves out the same spells of the players and on the wrong side', () => {
    const found = find(
      at(101, aura('APPLIED', mage, boss, MARK)),
      at(101, aura('APPLIED', boss, unit(WOLF, '0x1112'), MARK)),
      at(101, aura('APPLIED', mage, mage, POOL)),
      at(101, aura('APPLIED', boss, mage, RAGE)),
      ...blizzard(105, mage),
      at(106, attack(HAIL_HIT, boss, mage)),
    );
    expect(found).toEqual([]);
  });

  it('tells when and where a cast can hurt', () => {
    const [blizzardOfBoss, ...others] = find(
      ...blizzard(112, boss, { x: 7, y: 8, facing: 1.5 }),
      ...blizzard(159),
    );
    expect(blizzardOfBoss).toMatchObject({
      ...{ from: 10_000, activeFrom: 12_000, to: 15_000, isStopped: false, stacks: [] },
      place: { x: 7, y: 8, facing: 1.5 },
      unit: guid(BOSS),
    });
    // Not longer than the fight.
    expect(others).toMatchObject([{ from: 57_000, activeFrom: 59_000, to: 60_000 }]);
  });

  it('follows a slow cast from its start to its end', () => {
    const found = find(
      at(110, castStart(boss, WINTER_SPELL)),
      at(125, cast(boss, {}, { spell: WINTER_SPELL })),
    );
    expect(summarize(found)).toEqual([['Long Winter', 10, 25, []]]);
  });

  it('does not blame a cast that somebody stopped', () => {
    const found = find(
      ...blizzard(105),
      at(107, castStart(boss, BLIZZARD_SPELL)),
      at(108, interrupt(mage, boss, BLIZZARD_SPELL)),
      at(108.1, attack(BLIZZARD_HIT, warlock)),
    );
    expect(summarize(found)).toEqual([
      ['Blizzard', 3, 8, [8.1]],
      ['Blizzard', 7, 8, []],
    ]);
    expect(found[1]).toMatchObject({ isStopped: true, interrupt: { player: MAGE } });
    expect(found[1]?.place).toBeUndefined();
  });

  it('ends a channel that somebody interrupts', () => {
    const [channel] = find(
      at(110, cast(boss, {}, { spell: BLIZZARD_SPELL })),
      at(111.5, interrupt(mage, boss, BLIZZARD_SPELL)),
    );
    expect(channel).toMatchObject({ from: 10_000, to: 11_500, isStopped: false });
  });

  it('knows at whom an enemy casts something that is about the enemy', () => {
    const found = find(
      at(102, castStart(boss, BLIZZARD_SPELL)),
      at(104, cast(boss, {}, { spell: BLIZZARD_SPELL, target: mage })),
      ...blizzard(120),
    );
    expect(found).toMatchObject([{ unit: guid(BOSS), target: guid(MAGE) }, { unit: guid(BOSS) }]);
    expect(found[1]?.target).toBeUndefined();
  });

  it('is about the player at whom an enemy casts something that is no aura', () => {
    const found = find(
      at(102, castStart(boss, WEB_SPELL)),
      at(104, cast(boss, {}, { spell: WEB_SPELL, target: mage })),
      at(120, cast(boss, {}, { spell: WEB_SPELL })),
    );
    expect(found).toMatchObject([
      { mechanic: { name: 'Ice Web' }, from: 2000, activeFrom: 4000, to: 7000, unit: guid(MAGE) },
      { mechanic: { name: 'Ice Web' }, from: 20_000 },
    ]);
    expect(found.map(({ target }) => target)).toEqual([undefined, undefined]);
    expect(found[1]?.unit).toBeUndefined();
  });

  it('is over with the first death of that player, also if somebody resurrects them', () => {
    const [web] = find(
      ...[at(101, death(mage)), at(101.5, cast(mage))],
      at(102, castStart(boss, WEB_SPELL)),
      at(104, cast(boss, {}, { spell: WEB_SPELL, target: mage })),
      at(104.5, death(mage, { feigned: true })),
      at(105, death(warlock)),
      ...[at(106, death(mage)), at(106.2, cast(mage)), at(106.5, death(mage))],
    );
    expect(web).toMatchObject({ from: 2000, activeFrom: 4000, to: 6000 });
  });

  it('tells two enemies apart that cast the same at once', () => {
    const found = find(
      ...blizzard(110, boss),
      ...blizzard(110.1, queen),
      at(111, attack(BLIZZARD_HIT, mage, boss)),
      at(111.1, attack(BLIZZARD_HIT, mage, queen)),
      at(111.2, attack(BLIZZARD_HIT, warlock, boss)),
    );
    expect(found.map(({ unit: caster, hits }) => [caster?.guid, hits.length])).toEqual([
      [BOSS, 2],
      [OTHER_BOSS, 1],
    ]);
  });

  it('gives a hit to the cast that ended last, and not to the one that started last', () => {
    const found = find(
      at(101, castStart(boss, BLIZZARD_SPELL)),
      ...blizzard(104, queen),
      at(106, cast(boss, {}, { spell: BLIZZARD_SPELL })),
      at(107, attack(BLIZZARD_HIT, mage, NOBODY)),
    );
    expect(summarize(found)).toEqual([
      ['Blizzard', 1, 9, [7]],
      ['Blizzard', 2, 7, []],
    ]);
  });

  it.each([
    ['of the player whom the log blames', [MARK_HIT, mage, warlock], 2],
    ['that the player carries', [MARK, warlock, boss], 2],
    ['that the player got last', [MARK, mage, boss], 4],
    ['that began last', [MARK_HIT, priest, boss], 4],
    ['that began last if it blames nobody', [MARK_HIT, priest, NOBODY], 4],
  ] as const)('gives a hit to the mark %s', (_, [spellId, target, source], from) => {
    const found = find(
      at(101, aura('APPLIED', boss, mage, MARK)),
      at(102, aura('APPLIED', boss, warlock, MARK)),
      at(103, aura('REMOVED', boss, mage, MARK)),
      at(104, aura('APPLIED', boss, mage, MARK)),
      at(105, attack(spellId, target, source)),
      at(106, aura('APPLIED', boss, priest, MARK)),
    );
    const hurting = found.filter(({ hits }) => hits.length > 0);
    expect(hurting.map((mark) => mark.from / 1000)).toEqual([from]);
  });

  it('knows that a mark from before the pull did not begin last', () => {
    const found = find(
      at(101, aura('APPLIED', boss, mage, MARK)),
      // This is the first time that the log has this one.
      at(102, aura('REMOVED', boss, warlock, MARK)),
      at(103, attack(MARK_HIT, priest)),
    );
    expect(summarize(found)).toEqual([
      ['Frost Mark', 0, 2, []],
      ['Frost Mark', 1, 60, [3]],
    ]);
  });

  it('tells whom it hit, also through a shield, but not after the end', () => {
    const attackOn = (target: string) =>
      `SPELL_MISSED,${boss},${target},${HAIL_HIT.toString()},"Hail",16`;
    const [hail] = read(
      ...PULL,
      at(158, attack(HAIL_HIT, mage)),
      at(159, `${attackOn(warlock)},ABSORB,nil,509,565,nil,ST`),
      at(160, `${attackOn(priest)},RESIST,nil,120,ST`),
      at(160, KILL),
      at(160.05, attack(HAIL_HIT, mage)),
    );
    const spell = { id: HAIL_HIT, name: 'Hail', school: 16 };
    const same = { source: guid(BOSS), isAvoidable: false, isMissed: false };
    expect(hail?.hits).toEqual([
      { ...same, time: 58_000, player: MAGE, spell: { ...spell, name: 'Attack' } },
      { ...same, time: 59_000, player: WARLOCK, spell },
      { ...same, time: 60_000, player: PRIEST, spell, isMissed: true },
    ]);
  });

  it('tells whether a player could avoid a hit', () => {
    const [pool] = find(
      at(110, aura('APPLIED', puddle, puddle, POOL)),
      at(111, attack(POOL_HIT, mage, puddle)),
    );
    expect(pool?.hits).toMatchObject([{ player: MAGE, isAvoidable: true }]);
  });

  it('knows a mechanic without a signal from its hits', () => {
    const seconds = [110, 111, 116, 121.1, 140];
    const found = find(...seconds.map((second) => at(second, attack(HAIL_HIT, mage))));
    expect(summarize(found)).toEqual([
      ['Hail', 10, 16, [10, 11, 16]],
      ['Hail', 21.1, 21.1, [21.1]],
      ['Hail', 40, 40, [40]],
    ]);
    expect(found[0]?.unit).toBeUndefined();
  });

  it('knows a time that the log misses from its hits', () => {
    const seconds = [105, 111, 118, 123, 128.1, 130];
    const found = find(
      ...blizzard(110),
      ...seconds.map((second) => at(second, attack(BLIZZARD_HIT, mage))),
    );
    expect(summarize(found)).toEqual([
      ['Blizzard', 5, 5, [5]],
      ['Blizzard', 8, 13, [11, 18, 23]],
      ['Blizzard', 28.1, 30, [28.1, 30]],
    ]);
  });

  it('knows from its hits who cast what the log misses, but not who carried it', () => {
    const found = find(
      at(105, attack(BLIZZARD_HIT, mage)),
      at(106, attack(BLIZZARD_HIT, mage, queen)),
      at(107, attack(BLIZZARD_HIT, warlock)),
      at(108, attack(MARK_HIT, mage)),
      at(109, attack(WEB_HIT, mage)),
    );
    expect(summarize(found)).toEqual([
      ['Blizzard', 5, 7, [5, 7]],
      ['Blizzard', 6, 6, [6]],
      ['Frost Mark', 8, 8, [8]],
      ['Ice Web', 9, 9, [9]],
    ]);
    const units = found.map((one) => one.unit?.guid);
    expect(units).toEqual([BOSS, OTHER_BOSS, undefined, undefined]);
  });

  it('knows that the area of a cast is no longer there when a debuff of the cast hurts', () => {
    const [storm] = find(
      ...blizzard(110),
      ...[111, 113.5, 113.6, 117].map((second) => at(second, attack(BLIZZARD_HIT, mage))),
    );
    expect(storm?.hits).toHaveLength(4);
    expect(storm && findAreaHits(storm, CIRCLE).map(({ time }) => time)).toEqual([11_000, 13_500]);
  });

  it('knows where the middle of an area is', () => {
    const place = { x: 7, y: 8, facing: 1.5 };
    const [storm] = find(at(110, cast(boss, place, { spell: BLIZZARD_SPELL, target: mage })));
    const [mark] = find(at(110, aura('APPLIED', boss, mage, MARK)));
    const areas: MechanicArea[] = [
      CIRCLE,
      { ...CIRCLE, around: 'target' },
      { ...CIRCLE, around: 'caster' },
      { kind: 'cone', angle: 30, reach: 10 },
    ];
    const middles = [storm, mark].map((one) => areas.map((area) => one && findMiddle(one, area)));
    expect(middles).toEqual([
      [{ place, unit: guid(BOSS) }, { unit: guid(MAGE) }, { place }, { place, unit: guid(BOSS) }],
      [{ unit: guid(MAGE) }, {}, { unit: guid(BOSS) }, { unit: guid(MAGE) }],
    ]);
  });

  it('knows which hits of a mark the area is about, also after the mark is gone', () => {
    const [mark] = find(
      at(101, aura('APPLIED', boss, mage, MARK)),
      at(102, attack(MARK, mage)),
      at(103, aura('REMOVED', boss, mage, MARK)),
      at(106, attack(MARK_HIT, warlock)),
    );
    const areas = [CIRCLE, { ...CIRCLE, hits: [MARK_HIT] }];
    const times = areas.map((area) => mark && findAreaHits(mark, area).map(({ time }) => time));
    expect(times).toEqual([[2000, 6000], [6000]]);
  });

  it('has everything in the order of time', () => {
    const found = find(
      at(101, aura('APPLIED', boss, boss, RAGE)),
      at(102, attack(HAIL_HIT, mage)),
      ...blizzard(105),
      at(105, aura('APPLIED', boss, mage, MARK)),
    );
    expect(summarize(found).map(([name, from]) => [name, from])).toEqual([
      ['Cold Rage', 1],
      ['Hail', 2],
      ['Blizzard', 3],
      ['Frost Mark', 5],
    ]);
  });
});
