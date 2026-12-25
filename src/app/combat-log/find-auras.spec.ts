import { type AuraSpan, findAuras } from './find-auras';
import {
  at,
  aura,
  BOSS,
  cast,
  combatantInfo,
  debuff,
  IMP,
  KILL,
  MAGE,
  NOBODY,
  OTHER_BOSS,
  START,
  unit,
  WARLOCK,
  WOLF,
} from './testing/invented-log';
import { readFight } from './testing/read-fight';

describe('findAuras', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  /** Finds the auras in a fight that takes 60 seconds and starts at second 100. */
  function find(...lines: string[]): AuraSpan[] {
    const raid = [combatantInfo(MAGE, 1482), combatantInfo(WARLOCK, 1490)];
    const [before, during] = [true, false].map((isBefore) =>
      lines.filter((line) => line < at(100, '') === isBefore),
    );
    const start = [START, ...raid].map((fields) => at(100, fields));
    return findAuras(
      readFight(...(before ?? []), ...start, ...(during ?? []), at(160, KILL)).fight,
    );
  }

  /** From when to when each aura was there, in seconds after the pull. */
  function times(spans: AuraSpan[]) {
    return spans.map(({ from, to }) => [from / 1000, to / 1000]);
  }

  /** The number of stacks from each time on, in seconds after the pull. */
  function stacks(spans: AuraSpan[]) {
    return spans.map((span) => span.stacks.map(({ time, count }) => [time / 1000, count]));
  }

  it('tells who had what, from whom and when', () => {
    const spans = find(
      at(110, aura('APPLIED', warlock, mage)),
      at(120, aura('REFRESH', warlock, mage)),
      at(130, aura('REMOVED', warlock, mage)),
    );
    expect(spans).toEqual([
      {
        type: 'BUFF',
        spell: { id: 10157, name: 'Arcane Intellect', school: 64 },
        target: expect.objectContaining({ guid: MAGE }) as unknown,
        source: expect.objectContaining({ guid: WARLOCK }) as unknown,
        isOnEnemy: false,
        player: MAGE,
        from: 10_000,
        to: 30_000,
        renewals: [20_000],
        stacks: [{ time: 10_000, count: 1 }],
      },
    ]);
  });

  it('has the auras from before the pull, and those that last until the end', () => {
    const spans = find(
      at(90, aura('APPLIED', mage, mage)),
      at(95, aura('APPLIED', mage, warlock)),
      at(99, aura('REMOVED', mage, warlock)),
      at(150, aura('APPLIED', mage, warlock)),
    );
    expect(times(spans)).toEqual([
      [0, 60],
      [50, 60],
    ]);
  });

  it('starts at the pull what the log only has after it', () => {
    const { fight } = readFight(
      at(100, START),
      at(99.999, aura('APPLIED', mage, mage)),
      at(160, KILL),
    );
    expect(times(findAuras(fight))).toEqual([[0, 60]]);
  });

  it('leaves out what only starts after the end', () => {
    const { fight } = readFight(
      at(100, START),
      at(110, aura('APPLIED', mage, mage)),
      at(160, KILL),
      at(160.05, aura('REMOVED', mage, mage)),
      at(160.05, aura('APPLIED', mage, warlock)),
    );
    expect(times(findAuras(fight))).toEqual([[10, 60]]);
  });

  it('knows that a player already had an aura if the first event about it does not start it', () => {
    const spans = find(
      at(120, aura('REMOVED', mage, mage)),
      at(125, aura('REMOVED', mage, mage)),
      // Not for an enemy, which can come during the fight.
      at(130, aura('REMOVED', mage, boss)),
    );
    expect(times(spans)).toEqual([[0, 20]]);
  });

  it('ends an aura from before the pull even if the log names another creature then', () => {
    const spans = find(
      at(90, aura('APPLIED', boss, mage)),
      at(120, aura('REMOVED', unit(OTHER_BOSS), mage)),
    );
    expect(times(spans)).toEqual([[0, 20]]);
  });

  it('names what the game lists at the pull, if it can', () => {
    const spans = find(
      at(90, aura('APPLIED', mage, mage)),
      at(100, combatantInfo(MAGE, 1482, [10157, 1243969, 999])),
      at(100, combatantInfo(WARLOCK, 1490, [10157])),
    );
    expect(spans.map(({ player, spell }) => [player, spell.name])).toEqual([
      [MAGE, 'Arcane Intellect'],
      [MAGE, 'Well Fed'],
      [WARLOCK, 'Arcane Intellect'],
    ]);
    expect(spans[1]?.source).toMatchObject({ guid: MAGE, name: 'Ilvara-Dawnwhisper-Normal-EU' });
    expect(times(spans)).toEqual([
      [0, 60],
      [0, 60],
      [0, 60],
    ]);
  });

  it('keeps two of the same apart', () => {
    const spans = find(
      at(110, aura('APPLIED', mage, mage)),
      at(115, aura('APPLIED', mage, mage)),
      at(118, aura('APPLIED', warlock, mage)),
      at(119, aura('APPLIED', boss, mage)),
      at(120, aura('REMOVED', mage, mage)),
      at(122, aura('APPLIED', unit(OTHER_BOSS), mage)),
      at(125, aura('REMOVED', boss, mage)),
      at(130, aura('REMOVED', mage, mage)),
    );
    expect(times(spans)).toEqual([
      [10, 30],
      [15, 20],
      [18, 60],
      [19, 25],
      [22, 60],
    ]);
  });

  it('knows that a creature only has an aura once, even if the log starts it twice', () => {
    const [pet, otherBoss] = [unit(WOLF, '0x1112'), unit(OTHER_BOSS)];
    const spans = find(
      at(110, debuff('APPLIED', warlock, boss)),
      at(115, debuff('APPLIED', mage, boss)),
      at(115, debuff('APPLIED', mage, boss)),
      at(120, debuff('REMOVED', mage, boss)),
      at(121, aura('APPLIED', mage, pet)),
      at(121, aura('APPLIED', mage, pet)),
      at(122, aura('APPLIED', boss, otherBoss)),
      at(123, aura('APPLIED', otherBoss, otherBoss)),
      at(130, aura('REMOVED', mage, pet)),
    );
    expect(times(spans)).toEqual([
      [10, 60],
      [15, 20],
      [21, 30],
      [22, 60],
      [23, 60],
    ]);
    // As Warcraft Logs counts them.
    expect(spans[1]?.renewals).toEqual([15_000]);
  });

  it('counts the stacks, also those from before the first change', () => {
    const spans = find(
      at(90, debuff('APPLIED', boss, boss)),
      at(95, debuff('APPLIED_DOSE', boss, boss, 4)),
      at(110, debuff('APPLIED', mage, boss)),
      at(112, debuff('APPLIED_DOSE', mage, boss, 2)),
      at(114, debuff('REMOVED_DOSE', mage, boss, 1)),
      at(120, debuff('APPLIED', warlock, boss)),
    );
    expect(stacks(spans)).toEqual([
      [[0, 4]],
      [
        [10, 1],
        [12, 2],
        [14, 1],
      ],
      [[20, 1]],
    ]);
  });

  it('knows with how many stacks a spell starts once one of them loses a stack', () => {
    const spans = find(
      at(110, debuff('APPLIED', mage, boss)),
      at(112, debuff('REMOVED_DOSE', mage, boss, 2)),
      at(120, debuff('APPLIED', warlock, boss)),
    );
    expect(stacks(spans)).toEqual([
      [
        [10, 3],
        [12, 2],
      ],
      [[20, 3]],
    ]);
  });

  it('counts a cast once if the log has it as a stack and as a refresh', () => {
    const [span] = find(
      at(110, debuff('APPLIED', mage, boss)),
      at(112, debuff('APPLIED_DOSE', mage, boss, 2)),
      at(112, debuff('REFRESH', mage, boss)),
      at(114, debuff('APPLIED_DOSE', mage, boss, 3)),
      at(116, debuff('REFRESH', mage, boss)),
      // These are two casts.
      at(118, debuff('REFRESH', mage, boss)),
      at(118, debuff('REFRESH', mage, boss)),
    );
    expect(span?.renewals).toEqual([12_000, 14_000, 16_000, 18_000, 18_000]);
  });

  it('knows that the number of stacks at the start depends on the caster', () => {
    const spans = find(
      // This one had already lost a stack before the pull.
      at(105, debuff('REMOVED_DOSE', mage, mage, 1)),
      at(110, debuff('REMOVED', mage, mage)),
      at(115, debuff('APPLIED', mage, mage)),
      at(117, debuff('REMOVED_DOSE', mage, mage, 3)),
      at(120, debuff('REMOVED', mage, mage)),
      at(125, debuff('APPLIED', warlock, warlock)),
      at(127, debuff('REMOVED_DOSE', warlock, warlock, 2)),
      // This enemy comes into sight with more than a single cast gives.
      at(128, debuff('APPLIED', warlock, unit(OTHER_BOSS))),
      at(129, debuff('APPLIED_DOSE', warlock, unit(OTHER_BOSS), 6)),
      // Nothing changes these.
      at(130, debuff('APPLIED', mage, mage)),
      at(135, debuff('APPLIED', boss, boss)),
      at(140, debuff('APPLIED', warlock, boss)),
    );
    expect(spans.map((span) => span.stacks[0]?.count)).toEqual([2, 4, 3, 5, 4, 3, 3]);
  });

  it('tells which player an aura is about', () => {
    const [pet, imp] = [unit(WOLF, '0x1112'), unit(IMP, '0x2112')];
    const friend = unit(OTHER_BOSS, '0xa18');
    const spans = find(
      at(90, `SPELL_SUMMON,${warlock},${imp},688,"Summon Imp",32`),
      at(90, cast(pet, { owner: MAGE })),
      at(110, aura('APPLIED', warlock, pet)),
      at(111, aura('APPLIED', mage, friend)),
      at(112, debuff('APPLIED', mage, boss)),
      at(113, debuff('APPLIED', imp, boss)),
      at(114, debuff('APPLIED', boss, boss)),
      at(115, debuff('APPLIED', NOBODY, boss)),
      // These are left out.
      at(116, aura('APPLIED', mage, imp)),
      at(117, debuff('APPLIED', mage, unit(OTHER_BOSS, '0x1148'))),
    );
    expect(spans.map(({ isOnEnemy, player, pet }) => [isOnEnemy, player, pet?.guid])).toEqual([
      [false, MAGE, WOLF],
      [false, undefined, OTHER_BOSS],
      [true, MAGE, undefined],
      [true, WARLOCK, IMP],
      [true, undefined, undefined],
      [true, undefined, undefined],
    ]);
  });

  describe('when the game no longer sees an enemy', () => {
    const casters = ['01', '02', '03', '04', '05'].map((end) => unit(MAGE.replace('3D', end)));

    function weaken(second: number, change: string, sources = casters) {
      return sources.map((source) => at(second, debuff(change, source, boss)));
    }

    it('ends its auras at the last event about it', () => {
      const lost = casters.map(() => [10, 10]);
      expect(times(find(...weaken(110, 'APPLIED')))).toEqual(lost);
      const spans = find(...weaken(110, 'APPLIED'), at(140, debuff('APPLIED', mage, boss)));
      expect(times(spans)).toEqual([...lost, [40, 60]]);
    });

    it('goes on with the auras that the log starts again when it comes back', () => {
      const [first, second, third] = casters as [string, string, string];
      const spans = find(
        ...weaken(110, 'APPLIED'),
        at(112, debuff('APPLIED_DOSE', first, boss, 2)),
        at(140, debuff('APPLIED', mage, boss)),
        ...weaken(140.001, 'APPLIED', [first, second]),
        at(145, debuff('REMOVED', second, boss)),
        at(150, debuff('APPLIED', third, boss)),
      );
      expect(times(spans)).toEqual([
        [10, 60],
        [10, 45],
        // These ended while the game did not see it, and one of them started again later.
        [10, 12],
        [10, 12],
        [10, 12],
        [40, 60],
        [50, 60],
      ]);
      expect(spans[0]).toMatchObject({
        renewals: [12_000, 40_001],
        stacks: [
          { time: 10_000, count: 1 },
          { time: 12_000, count: 2 },
        ],
      });
    });

    it('goes on with an aura from before the pull, unless another creature casts it', () => {
      const spans = find(
        at(90, aura('APPLIED', boss, boss)),
        at(130, aura('APPLIED', boss, boss)),
        at(140, aura('APPLIED', unit(OTHER_BOSS), boss)),
      );
      expect(times(spans)).toEqual([
        [0, 60],
        [40, 60],
      ]);
    });

    it('notices each time that it comes back, and only ends its own auras', () => {
      const spans = find(
        at(110, debuff('APPLIED', mage, boss)),
        at(110, debuff('APPLIED', warlock, boss)),
        at(110, debuff('APPLIED', mage, unit(OTHER_BOSS))),
        at(120, debuff('APPLIED', mage, boss)),
        at(121, debuff('APPLIED', warlock, boss)),
        at(130, debuff('APPLIED', mage, boss)),
      );
      expect(times(spans)).toEqual([
        [10, 60],
        [10, 10],
        [10, 60],
        [21, 21],
      ]);
    });

    it('keeps the auras that the log does not start again if it was never away', () => {
      const spans = find(
        at(110, debuff('APPLIED', mage, boss)),
        at(115, debuff('APPLIED', warlock, boss)),
        at(117, debuff('APPLIED', mage, boss)),
      );
      expect(times(spans)).toEqual([
        [10, 60],
        [15, 60],
      ]);
    });

    it.each([
      ['there are few', weaken(110, 'APPLIED', casters.slice(1))],
      ['the fight ends soon after', weaken(158, 'APPLIED')],
      ['a player has them', casters.map((source) => at(110, debuff('APPLIED', source, mage)))],
      ['one of them goes on', [...weaken(110, 'APPLIED'), ...weaken(160, 'REFRESH').slice(4)]],
    ])('keeps its auras if %s', (_, lines) => {
      expect(times(find(...lines)).every(([, to]) => to === 60)).toBe(true);
    });
  });
});
