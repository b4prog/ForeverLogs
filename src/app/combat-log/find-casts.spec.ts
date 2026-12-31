import { type Cast, findCasts, findFailedCasts } from './find-casts';
import {
  at,
  BOSS,
  cast,
  castFailed,
  castStart,
  death,
  FROSTBOLT,
  hit,
  IMP,
  interrupt,
  KILL,
  MAGE,
  NOBODY,
  OTHER_BOSS,
  START,
  state,
  unit,
  WARLOCK,
  WOLF,
} from './testing/invented-log';
import { readFight } from './testing/read-fight';

const FIREBALL = '133,"Fireball",4';
const AUTO_SHOT = '75,"Auto Shot",1';
const AIMED_SHOT = '20904,"Aimed Shot",1';
const ARCANE_MISSILES = '10274,"Arcane Missiles",64';
/** An invented spell that takes 15 seconds. */
const LONG_WINTER = '901,"Long Winter",16';
const SLOW_SPELLS = new Map([[901, 15_000]]);

describe('findCasts', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  /** Finds the casts in a fight that takes 60 seconds and starts at second 100. */
  function find(...lines: string[]): Cast[] {
    return findCasts(readFight(at(100, START), ...lines, at(160, KILL)).fight, SLOW_SPELLS);
  }

  /** What was cast from when to when, in seconds after the pull. */
  function summarize(casts: Cast[]) {
    return casts.map(({ spell, from, time, isFinished }) => [
      spell.name,
      from / 1000,
      time / 1000,
      isFinished ? 'finished' : 'unfinished',
    ]);
  }

  /** The source finishes a spell. */
  function finish(source: string, spell = FROSTBOLT, target = NOBODY): string {
    return cast(source, {}, { spell, target });
  }

  it('tells how many combo points a cast used', () => {
    const eviscerate = { spell: '11300,"Eviscerate",1', target: boss };
    const casts = find(
      at(110, cast(mage, { power: '3|4,60|5,100|5,35|5' }, eviscerate)),
      at(120, cast(mage, { power: '3|4,60|2,100|5,45|0' }, eviscerate)),
      at(130, cast(mage, { power: '0,500,900,120' })),
    );
    expect(casts.map(({ comboPoints }) => comboPoints)).toEqual([5, undefined, undefined]);
  });

  it('tells who cast what on whom, from when to when', () => {
    const casts = find(
      at(110, castStart(mage)),
      at(112.5, finish(mage, FROSTBOLT, boss)),
      at(120, cast(boss, { x: 40, y: -5, facing: 1.5 }, { spell: FIREBALL, target: warlock })),
    );
    expect(casts).toEqual([
      {
        time: 12_500,
        from: 10_000,
        to: 12_500,
        isFinished: true,
        isByEnemy: false,
        source: expect.objectContaining({ guid: MAGE }) as unknown,
        target: expect.objectContaining({ guid: BOSS }) as unknown,
        place: { x: 1, y: 2, facing: 3 },
        spell: { id: 116, name: 'Frostbolt', school: 16 },
      },
      {
        time: 20_000,
        from: 20_000,
        to: 20_000,
        isFinished: true,
        isByEnemy: true,
        source: expect.objectContaining({ guid: BOSS }) as unknown,
        target: expect.objectContaining({ guid: WARLOCK }) as unknown,
        place: { x: 40, y: -5, facing: 1.5 },
        spell: { id: 133, name: 'Fireball', school: 4 },
      },
    ]);
  });

  it('does not finish a cast before the unit starts another one', () => {
    const casts = find(
      at(110, castStart(mage)),
      at(111, castStart(mage)),
      at(113, castStart(mage, FIREBALL)),
      at(116, finish(mage, FIREBALL)),
      // From another unit.
      at(117, finish(warlock)),
      // At once, so this is not the cast from before the other one.
      at(118, finish(mage)),
    );
    expect(summarize(casts)).toEqual([
      ['Frostbolt', 10, 10, 'unfinished'],
      ['Frostbolt', 11, 11, 'unfinished'],
      ['Fireball', 13, 16, 'finished'],
      ['Frostbolt', 17, 17, 'finished'],
      ['Frostbolt', 18, 18, 'finished'],
    ]);
    expect(casts[0]?.target).toBeUndefined();
    expect(casts[0]?.place).toBeUndefined();
  });

  it('lets a unit cast something at once during another cast', () => {
    const casts = find(at(110, castStart(mage)), at(111, cast(mage)), at(112, finish(mage)));
    expect(summarize(casts)).toEqual([
      ['Arcane Intellect', 11, 11, 'finished'],
      ['Frostbolt', 10, 12, 'finished'],
    ]);
  });

  it('knows that a hunter goes on with Auto Shot during another cast', () => {
    const casts = find(
      at(110, castStart(mage, AIMED_SHOT)),
      at(111, castStart(mage, AUTO_SHOT)),
      at(111.5, finish(mage, AUTO_SHOT)),
      at(112, castStart(mage, AUTO_SHOT)),
      at(113, finish(mage, AIMED_SHOT)),
      at(113.5, castStart(mage, AUTO_SHOT)),
    );
    expect(summarize(casts)).toEqual([
      ['Auto Shot', 11, 11.5, 'finished'],
      ['Auto Shot', 12, 12, 'unfinished'],
      ['Aimed Shot', 10, 13, 'finished'],
      ['Auto Shot', 13.5, 13.5, 'unfinished'],
    ]);
  });

  it('gives a slow spell up to 5 seconds more than it should take', () => {
    const casts = find(
      at(105, castStart(boss, LONG_WINTER)),
      at(125, finish(boss, LONG_WINTER)),
      at(130, castStart(boss, LONG_WINTER)),
      at(150.1, finish(boss, LONG_WINTER)),
    );
    expect(summarize(casts)).toEqual([
      ['Long Winter', 5, 25, 'finished'],
      ['Long Winter', 30, 30, 'unfinished'],
      ['Long Winter', 50.1, 50.1, 'finished'],
    ]);
  });

  it.each([
    ['a player', mage],
    ['an enemy', boss],
  ])('does not finish a cast of %s that would have taken too long', (_, source) => {
    const casts = find(at(110, castStart(source)), at(121, finish(source)));
    expect(summarize(casts)).toEqual([
      ['Frostbolt', 10, 10, 'unfinished'],
      ['Frostbolt', 21, 21, 'finished'],
    ]);
  });

  it('leaves out what can still go on at the end, unless the unit died', () => {
    const casts = find(
      at(149, castStart(boss)),
      at(154, finish(mage, FIREBALL)),
      at(155, castStart(mage)),
      at(156, castStart(warlock, AUTO_SHOT)),
      at(157, castStart(warlock)),
      at(158, death(warlock)),
    );
    expect(summarize(casts)).toEqual([
      ['Frostbolt', 49, 49, 'unfinished'],
      ['Fireball', 54, 54, 'finished'],
      ['Auto Shot', 56, 56, 'unfinished'],
      ['Frostbolt', 57, 57, 'unfinished'],
    ]);
  });

  it('leaves out a slow spell that can still go on at the end', () => {
    const casts = find(
      at(139.9, castStart(boss, LONG_WINTER)),
      at(140, castStart(unit(OTHER_BOSS), LONG_WINTER)),
    );
    expect(summarize(casts)).toEqual([['Long Winter', 39.9, 39.9, 'unfinished']]);
  });

  it('knows at the end that a unit stopped a cast to do something else', () => {
    const casts = find(
      at(154, castStart(mage, AUTO_SHOT)),
      at(155, castStart(mage)),
      at(156, finish(mage, FIREBALL)),
      // At the same time, so the cast can still go on.
      at(157, castStart(warlock)),
      at(157, finish(warlock, FIREBALL)),
    );
    expect(summarize(casts)).toEqual([
      ['Frostbolt', 55, 55, 'unfinished'],
      ['Fireball', 56, 56, 'finished'],
      ['Fireball', 57, 57, 'finished'],
    ]);
  });

  it('knows at the end that a unit stopped a cast to go on with a channel', () => {
    const casts = find(
      at(155, finish(mage, ARCANE_MISSILES)),
      at(155.5, castStart(mage)),
      at(156, finish(mage, ARCANE_MISSILES)),
    );
    expect(summarize(casts)).toEqual([
      ['Arcane Missiles', 55, 55, 'finished'],
      ['Frostbolt', 55.5, 55.5, 'unfinished'],
    ]);
  });

  it('leaves out what comes after the end of the fight', () => {
    const { fight } = readFight(at(100, START), at(160, KILL), at(160.05, finish(mage)));
    expect(findCasts(fight, SLOW_SPELLS)).toEqual([]);
  });

  it('counts the bolts of a channel as a single cast', () => {
    const bolts = [110, 110.5, 111.5, 113.5, 114.5].map((second) =>
      at(second, finish(mage, ARCANE_MISSILES, boss)),
    );
    const casts = find(at(109.5, cast(mage)), ...bolts, at(114, finish(warlock, ARCANE_MISSILES)));
    expect(summarize(casts)).toEqual([
      ['Arcane Intellect', 9.5, 9.5, 'finished'],
      ['Arcane Missiles', 10, 10, 'finished'],
      ['Arcane Missiles', 13.5, 13.5, 'finished'],
      ['Arcane Missiles', 14, 14, 'finished'],
    ]);
    // When the last bolt of each cast came.
    expect(casts.map(({ to }) => to / 1000)).toEqual([9.5, 11.5, 14.5, 14]);
  });

  it('still counts each cast of a spell that a player casts every second', () => {
    const casts = find(at(110, finish(mage)), at(111, finish(mage)));
    expect(casts).toHaveLength(2);
  });

  it('leaves out pets, totems, friends of the raid and objects', () => {
    const [imp, friend] = [unit(IMP, '0x2112'), unit(OTHER_BOSS, '0xa18')];
    const trap = unit('GameObject-0-5001-3052-41-180001-00004D5E72', '0xa48');
    const casts = find(
      at(105, `SPELL_SUMMON,${warlock},${imp},688,"Summon Imp",32`),
      at(110, castStart(unit(WOLF, '0x1112'))),
      at(112, finish(unit(WOLF, '0x1112'))),
      at(113, finish(imp)),
      // Once it is gone, nothing tells whose it was.
      at(114, finish(unit(IMP, '0xa28'))),
      at(115, finish(friend)),
      at(116, finish(trap)),
    );
    expect(casts).toEqual([]);
  });

  it('knows that an enemy casts if the log only has its state', () => {
    const [found, ...others] = find(
      at(110, `SPELL_CAST_SUCCESS,${NOBODY},${mage},${FROSTBOLT},${state(boss)}`),
      at(111, `SPELL_CAST_START,${NOBODY},${NOBODY},${FROSTBOLT}`),
    );
    expect(found).toMatchObject({ isByEnemy: true, isFinished: true });
    expect(found?.source).toBeUndefined();
    expect(others).toEqual([]);
  });

  describe('that somebody interrupts', () => {
    it('tells who did it and with what', () => {
      const casts = find(at(110, castStart(boss)), at(111, interrupt(mage, boss)));
      expect(summarize(casts)).toEqual([['Frostbolt', 10, 10, 'unfinished']]);
      expect(casts[0]?.interrupt).toEqual({
        time: 11_000,
        source: expect.objectContaining({ guid: MAGE }) as unknown,
        player: MAGE,
        spell: { id: 1769, name: 'Kick', school: 1 },
      });
    });

    it('does not finish the cast later', () => {
      const casts = find(
        at(110, castStart(boss)),
        at(111, interrupt(mage, boss)),
        at(112, finish(boss)),
      );
      expect(summarize(casts)).toEqual([
        ['Frostbolt', 10, 10, 'unfinished'],
        ['Frostbolt', 12, 12, 'finished'],
      ]);
      expect(casts[1]?.interrupt).toBeUndefined();
    });

    it('names the player whose pet did it, and no player for an enemy', () => {
      const wolf = unit(WOLF, '0x1112');
      const casts = find(
        at(105, `SPELL_SUMMON,${warlock},${wolf},883,"Call Pet",1`),
        at(110, castStart(boss)),
        at(111, interrupt(wolf, boss)),
        at(120, castStart(mage)),
        at(121, interrupt(boss, mage)),
        // It only belongs to another player later.
        at(130, `SPELL_SUMMON,${mage},${wolf},883,"Call Pet",1`),
      );
      expect(casts.map(({ interrupt }) => interrupt?.player)).toEqual([WARLOCK, undefined]);
      expect(casts.map(({ interrupt }) => interrupt?.source?.guid)).toEqual([WOLF, BOSS]);
    });

    it('finds the channel that was already finished', () => {
      const casts = find(
        at(110, finish(mage)),
        at(112, finish(mage)),
        at(112.5, interrupt(boss, mage)),
        // The log does not have what this one stopped.
        at(115, interrupt(boss, mage)),
      );
      expect(summarize(casts)).toEqual([
        ['Frostbolt', 10, 10, 'finished'],
        ['Frostbolt', 12, 12, 'finished'],
        ['Frostbolt', 15, 15, 'unfinished'],
      ]);
      expect(casts.map(({ interrupt }) => interrupt?.time)).toEqual([undefined, 12_500, 15_000]);
    });

    it('finds the cast that goes on, and not the last one that was finished', () => {
      const casts = find(
        at(110, finish(mage)),
        at(112, castStart(mage)),
        at(113, interrupt(boss, mage)),
      );
      expect(casts.map(({ from, interrupt }) => [from, interrupt?.time])).toEqual([
        [10_000, undefined],
        [12_000, 13_000],
      ]);
    });

    it('does not take a cast for a channel, nor one from too long ago', () => {
      const { fight } = readFight(
        at(100, START),
        at(101, finish(warlock)),
        at(110, castStart(mage)),
        at(112, finish(mage)),
        at(140, interrupt(boss, mage)),
        at(162, interrupt(boss, warlock)),
        at(170, KILL),
      );
      const casts = findCasts(fight, SLOW_SPELLS);
      expect(summarize(casts)).toEqual([
        ['Frostbolt', 1, 1, 'finished'],
        ['Frostbolt', 10, 12, 'finished'],
        ['Frostbolt', 40, 40, 'unfinished'],
        ['Frostbolt', 62, 62, 'unfinished'],
      ]);
      expect(casts.map(({ interrupt }) => interrupt?.time)).toEqual([
        undefined,
        undefined,
        40_000,
        62_000,
      ]);
    });

    it('adds a cast whose start the log does not have', () => {
      const casts = find(
        at(101, interrupt(mage, boss)),
        at(110, castStart(boss, FIREBALL)),
        at(111, interrupt(mage, boss)),
        at(112, finish(boss, FIREBALL)),
      );
      expect(summarize(casts)).toEqual([
        ['Frostbolt', 1, 1, 'unfinished'],
        ['Frostbolt', 11, 11, 'unfinished'],
        ['Fireball', 10, 12, 'finished'],
      ]);
      expect(casts.map(({ interrupt }) => interrupt?.time)).toEqual([1000, 11_000, undefined]);
    });
  });
});

describe('findFailedCasts', () => {
  it('has the reasons that the game gave during the fight', () => {
    const mage = unit(MAGE);
    const { fight } = readFight(
      at(100, START),
      at(99.999, castFailed(mage, 'Out of range')),
      at(110, castFailed(mage, 'Not enough mana', FIREBALL)),
      at(111, hit(mage, unit(BOSS))),
      at(160, KILL),
      at(160.05, castFailed(mage, 'Out of range')),
    );
    const source = expect.objectContaining({ guid: MAGE }) as unknown;
    expect(findFailedCasts(fight)).toEqual([
      {
        time: 0,
        source,
        spell: { id: 116, name: 'Frostbolt', school: 16 },
        reason: 'Out of range',
      },
      {
        time: 10_000,
        source,
        spell: { id: 133, name: 'Fireball', school: 4 },
        reason: 'Not enough mana',
      },
    ]);
  });
});
