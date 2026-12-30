import { findCastTracks } from './find-cast-tracks';
import {
  at,
  aura,
  BOSS,
  cast,
  castStart,
  FROSTBOLT,
  interrupt,
  KILL,
  MAGE,
  NOBODY,
  START,
  state,
  unit,
  WARLOCK,
} from './testing/invented-log';
import { readFight } from './testing/read-fight';

const FIREBALL = '133,"Fireball",4';
const COMBUSTION = '11129,"Combustion",4';
const FIRE_BLAST = '10199,"Fire Blast",4';
const BLINK = '1953,"Blink",64';
const EVOCATION = '12051,"Evocation",64';
const AUTO_SHOT = '75,"Auto Shot",1';
/** An invented spell that takes 15 seconds. */
const LONG_WINTER = '901,"Long Winter",16';
const SLOW_SPELLS = new Map([[901, 15_000]]);

describe('findCastTracks', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  /** Finds what everybody does in a fight that takes 60 seconds and starts at second 100. */
  function find(...lines: string[]) {
    return findCastTracks(readFight(at(100, START), ...lines, at(160, KILL)).fight, SLOW_SPELLS);
  }

  /** What one of them does from when to when, in seconds after the pull. */
  function summarize(lines: string[], guid = MAGE) {
    return find(...lines)
      .get(guid)
      ?.map(({ from, to, state: name, spells }) => [
        ...[from / 1000, to / 1000],
        `${name} ${spells.map((spell) => spell.name).join(', ')}`,
      ]);
  }

  /** The source finishes a spell. */
  function finish(source: string, spell = FROSTBOLT): string {
    return cast(source, {}, { spell });
  }

  it('shows a cast from its start to its end, and then its name for a while', () => {
    const tracks = find(at(110, castStart(mage)), at(112.5, finish(mage)));
    expect([...tracks]).toEqual([
      [
        MAGE,
        [
          {
            ...{
              state: 'casting',
              spells: [{ id: 116, name: 'Frostbolt', school: 16 }],
              castTime: 2500,
            },
            ...{ from: 10_000, to: 12_500, since: 10_000 },
          },
          {
            ...{ state: 'finished', spells: [{ id: 116, name: 'Frostbolt', school: 16 }] },
            ...{ from: 12_500, to: 15_500, since: 12_500 },
          },
        ],
      ],
    ]);
  });

  it('shows a slow cast until its end', () => {
    const lines = [at(110, castStart(boss, LONG_WINTER)), at(125, finish(boss, LONG_WINTER))];
    expect(summarize(lines, BOSS)).toEqual([
      [10, 25, 'casting Long Winter'],
      [25, 28, 'finished Long Winter'],
    ]);
  });

  it('knows the target from the start of a cast, unless the cast is never finished', () => {
    const phases = find(
      at(110, castStart(mage)),
      at(112.5, cast(mage, {}, { spell: FROSTBOLT, target: boss })),
      at(120, castStart(mage)),
      at(121, castStart(mage)),
      at(123, finish(mage)),
    ).get(MAGE);
    expect(phases?.map(({ state, target }) => [state, target?.guid])).toEqual([
      ['casting', BOSS],
      ['finished', BOSS],
      ['unfinished', undefined],
      ['casting', undefined],
      ['finished', undefined],
    ]);
  });

  it('tells the target of spells that are cast at once only if they share it', () => {
    const on = (target: string | undefined, spell: string) => cast(mage, {}, { spell, target });
    const lines = [
      ...[at(110, on(boss, FIRE_BLAST)), at(110.1, on(boss, FROSTBOLT))],
      ...[at(120, on(boss, FIRE_BLAST)), at(120.1, on(warlock, FROSTBOLT))],
      ...[at(130, on(undefined, COMBUSTION)), at(130.1, on(boss, FROSTBOLT))],
      // The first Frostbolt has another target than the last one, although the replay names it once.
      ...[at(140, on(warlock, FROSTBOLT)), at(140.1, on(boss, FROSTBOLT))],
    ];
    const targets = find(...lines)
      .get(MAGE)
      ?.filter(({ from }) => from % 1000 !== 0)
      .map(({ target }) => target?.guid);
    expect(targets).toEqual([BOSS, undefined, BOSS, undefined]);
  });

  it('shows casts that follow each other at once, each with its own cast time', () => {
    const lines = [
      ...[at(110, castStart(mage)), at(112, finish(mage))],
      ...[at(112, castStart(mage)), at(113.5, finish(mage))],
    ];
    expect(summarize(lines)).toEqual([
      [10, 12, 'casting Frostbolt'],
      [12, 13.5, 'casting Frostbolt'],
      [13.5, 16.5, 'finished Frostbolt'],
    ]);
    const castTimes = find(...lines)
      .get(MAGE)
      ?.map(({ castTime }) => castTime);
    expect(castTimes).toEqual([2000, 1500, undefined]);
  });

  it('names a spell without a cast time until the next one', () => {
    expect(
      summarize([
        at(110, finish(mage, FIRE_BLAST)),
        at(112, finish(mage, BLINK)),
        at(113.5, castStart(mage)),
        at(115.5, finish(mage)),
      ]),
    ).toEqual([
      [10, 12, 'finished Fire Blast'],
      [12, 13.5, 'finished Blink'],
      [13.5, 15.5, 'casting Frostbolt'],
      [15.5, 18.5, 'finished Frostbolt'],
    ]);
  });

  it('names the spells that a unit casts at nearly the same time together', () => {
    expect(
      summarize([
        at(109, finish(mage)),
        at(110, finish(mage, COMBUSTION)),
        at(110.3, finish(mage, FIRE_BLAST)),
        at(110.5, finish(mage, COMBUSTION)),
        at(110.9, finish(mage, BLINK)),
      ]),
    ).toEqual([
      [9, 10, 'finished Frostbolt'],
      [10, 10.3, 'finished Combustion'],
      [10.3, 10.5, 'finished Combustion, Fire Blast'],
      [10.5, 10.9, 'finished Combustion, Fire Blast'],
      [10.9, 13.9, 'finished Combustion, Blink'],
    ]);
  });

  it('names at most four spells together', () => {
    const spells = [FROSTBOLT, FIREBALL, COMBUSTION, FIRE_BLAST, BLINK];
    const phases = summarize(spells.map((spell) => at(110, finish(mage, spell))));
    expect(phases).toEqual([[10, 13, 'finished Fireball, Combustion, Fire Blast, Blink']]);
  });

  it('shows a channel until it ends, and then its name if that was very soon', () => {
    const channel = (from: number, to: number) => [
      at(from, finish(mage, EVOCATION)),
      at(from, aura('APPLIED', mage, mage, 12051)),
      at(to, aura('REMOVED', mage, mage, 12051)),
    ];
    const lines = [...channel(110, 112), ...channel(120, 128)];
    expect(summarize(lines)).toEqual([
      [10, 12, 'channeling Evocation'],
      [12, 13, 'finished Evocation'],
      [20, 28, 'channeling Evocation'],
    ]);
    // The spell is not new any more.
    expect(find(...lines).get(MAGE)?.[1]?.since).toBe(10_000);
  });

  it('does not let the end of a channel hide the next cast', () => {
    expect(
      summarize([
        at(110, finish(mage, EVOCATION)),
        at(110, aura('APPLIED', mage, mage, 12051)),
        at(111.95, castStart(mage)),
        at(112, aura('REMOVED', mage, mage, 12051)),
        at(114, finish(mage)),
      ]),
    ).toEqual([
      [10, 11.95, 'channeling Evocation'],
      [11.95, 14, 'casting Frostbolt'],
      [14, 17, 'finished Frostbolt'],
    ]);
  });

  it('tells that a unit did not finish a cast', () => {
    expect(
      summarize([
        at(110, castStart(mage)),
        at(120, castStart(mage)),
        at(120.4, finish(mage, BLINK)),
        at(120.8, castStart(mage)),
      ]),
    ).toEqual([
      [10, 13, 'unfinished Frostbolt'],
      [20, 20.4, 'unfinished Frostbolt'],
      [20.4, 20.8, 'finished Blink'],
      [20.8, 23.8, 'unfinished Frostbolt'],
    ]);
  });

  it('shows a cast until somebody interrupts it', () => {
    const lines = [
      at(110, castStart(boss)),
      at(111, interrupt(mage, boss)),
      at(120, castStart(boss, FIREBALL)),
      at(121, interrupt(mage, boss, FIREBALL)),
      at(130, castStart(warlock)),
      at(132, finish(warlock)),
    ];
    expect(summarize(lines, BOSS)).toEqual([
      [10, 11, 'casting Frostbolt'],
      [11, 14, 'interrupted Frostbolt'],
      [20, 21, 'casting Fireball'],
      [21, 24, 'interrupted Fireball'],
    ]);
    // Only somebody else finished one of these spells, and so the log has its cast time.
    const castTimes = find(...lines)
      .get(BOSS)
      ?.map(({ castTime }) => castTime);
    expect(castTimes).toEqual([2000, undefined, undefined, undefined]);
  });

  it('goes on with the cast of a boss that does something else at the same time', () => {
    const lines = [
      at(109, finish(boss, BLINK)),
      at(110, castStart(boss)),
      at(111, finish(boss, FIRE_BLAST)),
      at(115, finish(boss)),
    ];
    expect(summarize(lines, BOSS)).toEqual([
      [9, 10, 'finished Blink'],
      [10, 15, 'casting Frostbolt'],
      [15, 18, 'finished Frostbolt'],
    ]);
  });

  it('leaves out Auto Shot, and casts of nobody', () => {
    const tracks = find(
      at(110, castStart(mage, AUTO_SHOT)),
      at(110.5, finish(mage, AUTO_SHOT)),
      at(111, `SPELL_CAST_SUCCESS,${NOBODY},${mage},${FROSTBOLT},${state(boss)}`),
      at(112, finish(warlock)),
    );
    expect([...tracks.keys()]).toEqual([WARLOCK]);
  });
});
