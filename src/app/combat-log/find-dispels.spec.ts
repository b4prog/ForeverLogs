import { type Dispel, findDispels } from './find-dispels';
import {
  at,
  aura,
  BOSS,
  combatantInfo,
  debuff,
  dispel,
  KILL,
  MAGE,
  START,
  unit,
  WARLOCK,
  WOLF,
} from './testing/invented-log';
import { readFight } from './testing/read-fight';

describe('findDispels', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
  const RAID = [at(100, combatantInfo(MAGE, 1482)), at(100, combatantInfo(WARLOCK, 1490))];

  /** Finds the dispels in a fight that takes 60 seconds and starts at second 100. */
  function find(...lines: string[]): Dispel[] {
    return findDispels(readFight(at(100, START), ...RAID, ...lines, at(160, KILL)).fight);
  }

  /** From when to when each target had the aura, in seconds after the pull. */
  function summarize(dispels: Dispel[]) {
    return dispels.map(({ target, from, time, isDone }) => [
      target.guid,
      from / 1000,
      time / 1000,
      isDone ? 'dispelled' : 'missed',
    ]);
  }

  /** The boss gives a debuff to a unit, which has it until a time. */
  function suffer(target: string, from: number, to: number): string[] {
    return [at(from, debuff('APPLIED', boss, target)), at(to, debuff('REMOVED', boss, target))];
  }

  it('tells who removed what from whom, and when it started', () => {
    const [applied, removed] = suffer(mage, 110, 114);
    const dispels = find(applied ?? '', at(114, dispel(warlock, mage)), removed ?? '');
    expect(dispels).toEqual([
      {
        time: 14_000,
        from: 10_000,
        isDone: true,
        isByEnemy: false,
        source: expect.objectContaining({ guid: WARLOCK }) as unknown,
        player: WARLOCK,
        target: expect.objectContaining({ guid: MAGE }) as unknown,
        aura: { id: 11597, name: 'Sunder Armor', school: 1 },
        spell: { id: 4987, name: 'Cleanse', school: 2 },
      },
    ]);
  });

  it('has the same auras that ended without a dispel', () => {
    const dispels = find(
      ...suffer(mage, 105, 109),
      at(110, debuff('APPLIED', boss, warlock)),
      at(114, dispel(mage, warlock)),
      // The log has the end a little later.
      at(114.005, debuff('REMOVED', boss, warlock)),
      ...suffer(warlock, 120, 128),
      // Another aura, which nobody ever dispelled.
      at(130, aura('APPLIED', boss, mage)),
      at(131, aura('REMOVED', boss, mage)),
    );
    expect(summarize(dispels)).toEqual([
      [MAGE, 5, 9, 'missed'],
      [WARLOCK, 10, 14, 'dispelled'],
      [WARLOCK, 20, 28, 'missed'],
    ]);
    expect(dispels[0]).toEqual({
      time: 9000,
      from: 5000,
      isDone: false,
      isByEnemy: false,
      target: expect.objectContaining({ guid: MAGE }) as unknown,
      aura: { id: 11597, name: 'Sunder Armor', school: 1 },
    });
  });

  it('tells the aura apart from others on the same player and on others', () => {
    const dispels = find(
      at(105, aura('APPLIED', boss, mage)),
      at(110, debuff('APPLIED', boss, mage)),
      at(112, debuff('APPLIED', boss, warlock)),
      at(114, aura('REMOVED', boss, mage)),
      at(114, debuff('REMOVED', boss, warlock)),
      at(114, dispel(warlock, mage)),
      at(114.005, debuff('REMOVED', boss, mage)),
    );
    expect(summarize(dispels)).toEqual([
      [MAGE, 10, 14, 'dispelled'],
      [WARLOCK, 12, 14, 'missed'],
    ]);
  });

  it('finds the aura even if the log has its end a little earlier', () => {
    const dispels = find(...suffer(mage, 110, 113.995), at(114, dispel(warlock, mage)));
    expect(summarize(dispels)).toEqual([[MAGE, 10, 14, 'dispelled']]);
  });

  it('does not take an aura that only starts after the dispel', () => {
    const dispels = find(
      ...suffer(mage, 110, 112),
      at(112, dispel(warlock, mage)),
      at(114, dispel(warlock, mage)),
      ...suffer(mage, 114.005, 120),
    );
    expect(summarize(dispels)).toEqual([
      [MAGE, 10, 12, 'dispelled'],
      [MAGE, 14, 14, 'dispelled'],
      [MAGE, 14.005, 20, 'missed'],
    ]);
  });

  it('leaves out what nobody dispelled, and what is still there at the end', () => {
    expect(find(...suffer(mage, 105, 109))).toEqual([]);
    const dispels = find(
      at(110, debuff('APPLIED', boss, mage)),
      at(114, dispel(warlock, mage)),
      at(114, debuff('REMOVED', boss, mage)),
      at(150, debuff('APPLIED', boss, mage)),
    );
    expect(summarize(dispels)).toEqual([[MAGE, 10, 14, 'dispelled']]);
  });

  it('knows that a dispel can only remove a stack', () => {
    const dispels = find(
      at(110, debuff('APPLIED', boss, mage)),
      at(112, debuff('APPLIED_DOSE', boss, mage, 2)),
      at(114, dispel(warlock, mage)),
      at(114, debuff('REMOVED_DOSE', boss, mage, 1)),
      at(118, dispel(warlock, mage)),
      at(118, debuff('REMOVED', boss, mage)),
    );
    expect(summarize(dispels)).toEqual([
      [MAGE, 10, 14, 'dispelled'],
      [MAGE, 10, 18, 'dispelled'],
    ]);
  });

  it('does not count a dispel that failed', () => {
    const cleanse = `${warlock},${mage},4987,"Cleanse",2,11597,"Sunder Armor",1`;
    const dispels = find(
      at(110, debuff('APPLIED', boss, mage)),
      at(112, `SPELL_DISPEL_FAILED,${cleanse}`),
      at(114, dispel(warlock, mage)),
      at(114, debuff('REMOVED', boss, mage)),
    );
    expect(summarize(dispels)).toEqual([[MAGE, 10, 14, 'dispelled']]);
  });

  it('tells two auras apart that end together', () => {
    const [first, second] = [boss, unit(BOSS.replace('5E6F', '5E72'))];
    const dispels = find(
      at(110, debuff('APPLIED', first, mage)),
      at(112, debuff('APPLIED', second, mage)),
      at(114, dispel(warlock, mage)),
      at(114, dispel(warlock, mage)),
      at(114, debuff('REMOVED', first, mage)),
      at(114, debuff('REMOVED', second, mage)),
    );
    expect(summarize(dispels)).toEqual([
      [MAGE, 10, 14, 'dispelled'],
      [MAGE, 12, 14, 'dispelled'],
    ]);
  });

  it('does not expect the raid to dispel from an enemy what it can dispel from a player', () => {
    const dispels = find(
      at(110, debuff('APPLIED', boss, mage)),
      at(114, dispel(warlock, mage)),
      at(114, debuff('REMOVED', boss, mage)),
      at(120, debuff('APPLIED', mage, boss)),
      at(125, debuff('REMOVED', mage, boss)),
    );
    expect(summarize(dispels)).toEqual([[MAGE, 10, 14, 'dispelled']]);
  });

  it('names the player whose pet did it, and no player for an enemy', () => {
    const wolf = unit(WOLF, '0x1112');
    const dispels = find(
      at(105, `SPELL_SUMMON,${warlock},${wolf},883,"Call Pet",1`),
      at(110, debuff('APPLIED', boss, mage)),
      at(114, dispel(wolf, mage)),
      at(114, debuff('REMOVED', boss, mage)),
      at(120, debuff('APPLIED', mage, warlock)),
      at(121, dispel(boss, warlock)),
      at(121, debuff('REMOVED', mage, warlock)),
      // It only belongs to another player later.
      at(130, `SPELL_SUMMON,${mage},${wolf},883,"Call Pet",1`),
    );
    expect(dispels.map(({ isByEnemy, player }) => [isByEnemy, player])).toEqual([
      [false, WARLOCK],
      [true, undefined],
    ]);
  });

  it('does not call missed what only an enemy dispelled', () => {
    const dispels = find(
      at(110, debuff('APPLIED', boss, mage)),
      at(114, dispel(boss, mage)),
      at(114, debuff('REMOVED', boss, mage)),
      ...suffer(mage, 120, 125),
    );
    expect(summarize(dispels)).toEqual([[MAGE, 10, 14, 'dispelled']]);
  });

  it('has a dispel even if the log does not have the aura or comes after the end', () => {
    const { fight } = readFight(
      at(100, START),
      ...suffer(boss, 105, 109),
      at(120, dispel(mage, boss)),
      ...suffer(boss, 130, 135),
      at(160, KILL),
      at(160.05, dispel(mage, boss)),
    );
    expect(summarize(findDispels(fight))).toEqual([[BOSS, 20, 20, 'dispelled']]);
  });
});
