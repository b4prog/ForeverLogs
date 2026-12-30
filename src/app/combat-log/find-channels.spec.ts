import { findCasts } from './find-casts';
import { findChannelEnds } from './find-channels';
import {
  at,
  aura,
  BOSS,
  cast,
  castStart,
  death,
  KILL,
  MAGE,
  melee,
  START,
  unit,
  WARLOCK,
} from './testing/invented-log';
import { readFight } from './testing/read-fight';

const ID = 18807;
const SPELL = `${ID.toString()},"Mind Flay",32`;
const ARCANE_MISSILES = '10274,"Arcane Missiles",64';

describe('findChannelEnds', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  /**
   * Finds the channels in a fight that takes 60 seconds and starts at second 100. Tells when each of them
   * began and ended, in seconds after the pull.
   */
  function find(...lines: string[]): number[][] {
    const { fight } = readFight(at(100, START), ...lines, at(160, KILL));
    const ends = findChannelEnds(fight, findCasts(fight, new Map()));
    return [...ends].map(([{ time }, end]) => [time / 1000, end / 1000]);
  }

  /** The mage gives the boss an aura from one second to another one. */
  function channel(from: number, to: number, [source, target] = [mage, boss]): string[] {
    return [
      at(from, cast(source, {}, { spell: SPELL, target })),
      at(from + 0.05, aura('APPLIED', source, target, ID)),
      at(to, aura('REMOVED', source, target, ID)),
    ];
  }

  it('knows that a spell is a channel if its caster does nothing else before its aura ends', () => {
    const channels = find(
      ...channel(110, 113),
      at(113.1, cast(mage)),
      ...channel(120, 122.5),
      // What others do does not matter.
      at(121, cast(warlock)),
      at(121.5, melee(boss, warlock)),
    );
    expect(channels).toEqual([
      [10, 13],
      [20, 22.5],
    ]);
  });

  it.each([
    ['casts another spell', at(111, cast(mage))],
    ['starts to cast another spell', at(111, castStart(mage))],
    ['attacks without a spell', at(111, melee(mage, boss))],
    ['misses an attack without a spell', at(111, `SWING_MISSED,${mage},${boss},DODGE,0`)],
    ['dies', at(111, death(mage))],
  ])('knows that a spell is none if its caster %s before its aura ends', (_, line) => {
    expect(find(at(110, cast(mage)), ...channel(110, 113), line)).toEqual([]);
  });

  it('does not mind what the caster does before and after the channel', () => {
    const others = [at(105, melee(mage, boss)), at(114, melee(mage, boss))];
    expect(find(...others, ...channel(110, 113))).toEqual([[10, 13]]);
  });

  it('knows that a player can only seem to be dead', () => {
    expect(find(...channel(110, 113), at(111, death(mage, { feigned: true })))).toEqual([[10, 13]]);
  });

  it.each([
    [110.2, [[10, 13]]],
    [110.201, []],
    [112.849, []],
    [112.85, [[10, 13]]],
  ])(
    'allows another cast, here at second %d, only within 150 ms of the start and the end',
    (second, channels) => {
      // The aura begins at second 110.05.
      expect(find(...channel(110, 113), at(second, cast(mage)))).toEqual(channels);
    },
  );

  it.each([
    [109.849, []],
    [109.85, [[9.85, 13]]],
    [110.15, [[10.15, 13]]],
    [110.151, []],
  ])(
    'finds the cast of an aura, here at second %d, only within 150 ms of its start',
    (second, channels) => {
      const lines = [
        at(second, cast(mage, {}, { spell: SPELL, target: boss })),
        at(110, aura('APPLIED', mage, boss, ID)),
        at(113, aura('REMOVED', mage, boss, ID)),
      ];
      expect(find(...lines)).toEqual(channels);
    },
  );

  it('knows that a cast did not give somebody an aura that was already over', () => {
    const lines = [
      at(120, aura('APPLIED', mage, boss, ID)),
      at(120.05, aura('REMOVED', mage, boss, ID)),
      at(120.1, cast(mage, {}, { spell: SPELL, target: boss })),
    ];
    expect(find(...channel(110, 113), ...lines)).toEqual([[10, 13]]);
  });

  it('knows that a caster can channel the spell again before the last one ends', () => {
    const channels = find(
      at(110, cast(mage, {}, { spell: SPELL, target: boss })),
      at(110, aura('APPLIED', mage, boss, ID)),
      at(113, cast(mage, {}, { spell: SPELL, target: boss })),
      at(113, aura('REFRESH', mage, boss, ID)),
      at(116, aura('REMOVED', mage, boss, ID)),
    );
    expect(channels).toEqual([
      [10, 16],
      [13, 16],
    ]);
  });

  it('forgives a single exception among ten', () => {
    const casts = Array.from({ length: 10 }, (_, index) =>
      channel(101 + 5 * index, 104 + 5 * index),
    );
    const [first, second] = [at(102, cast(mage)), at(107, cast(mage))];
    expect(find(...casts.flat(), first)).toHaveLength(10);
    expect(find(...casts.flat(), first, second)).toEqual([]);
  });

  it('learns nothing from an aura that is too short, or that goes on at the end', () => {
    const short = channel(110, 110.9);
    const last = [
      at(158, cast(mage, {}, { spell: SPELL })),
      at(158, aura('APPLIED', mage, boss, ID)),
    ];
    expect(find(...short, ...last)).toEqual([]);
    // The aura of this one takes exactly a second.
    expect(find(...short, ...channel(120, 121.05), ...last)).toEqual([
      [10, 10.9],
      [20, 21.05],
      [58, 60],
    ]);
  });

  it('goes on until the last aura of a cast ends', () => {
    const channels = find(
      at(110, cast(mage, {}, { spell: SPELL })),
      ...[boss, warlock, mage].map((target) => at(110.1, aura('APPLIED', mage, target, ID))),
      at(112, aura('REMOVED', mage, boss, ID)),
      at(114, aura('REMOVED', mage, warlock, ID)),
      at(113, aura('REMOVED', mage, mage, ID)),
    );
    expect(channels).toEqual([[10, 14]]);
  });

  it('does not take a spell for a channel because of the aura of the last cast', () => {
    const channels = find(
      at(108, castStart(mage, SPELL)),
      at(110, cast(mage, {}, { spell: SPELL, target: boss })),
      // At the same time as the aura, but this cast takes time.
      at(110, castStart(mage, SPELL)),
      at(110.1, aura('APPLIED', mage, boss, ID)),
      at(112, cast(mage, {}, { spell: SPELL, target: boss })),
      at(113, aura('REMOVED', mage, boss, ID)),
    );
    expect(channels).toEqual([]);
  });

  it('does not take a spell for a channel because of the aura of another spell', () => {
    const lines = channel(110, 113).slice(1);
    expect(find(at(110, cast(mage)), ...lines)).toEqual([]);
  });

  it('does not take a spell with a cast time for a channel, nor an aura from somebody else', () => {
    const slow = [at(108, castStart(mage, SPELL)), ...channel(110, 113)];
    expect(find(...slow)).toEqual([]);
    const other = [
      at(110, cast(warlock, {}, { spell: SPELL })),
      at(110, aura('APPLIED', mage, boss, ID)),
    ];
    expect(find(...other, at(113, aura('REMOVED', mage, boss, ID)))).toEqual([]);
  });

  it('knows that a spell with several bolts ends with the last one', () => {
    const bolts = [110, 110.5, 111.5].map((second) =>
      at(second, cast(mage, {}, { spell: ARCANE_MISSILES, target: boss })),
    );
    expect(find(...bolts)).toEqual([[10, 11.5]]);
  });
});
