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
  meleeLanded,
  NOBODY,
  OTHER_BOSS,
  START,
  state,
  unit,
  WARLOCK,
  WIPE,
} from '../combat-log/testing/invented-log';
import type { Death, HealthChange } from '../combat-log/find-deaths';
import { readFight } from '../combat-log/testing/read-fight';
import { findJournal, type JournalLine } from './find-journal';
import { findOccurrences } from './find-occurrences';
import { findPhases } from './find-phases';
import type { KnownBoss, Phase } from './mechanic';

const [MARK, POOL, STORM, SHELL, CURSE, WEB] = [901, 902, 903, 904, 905, 906];
const [MARK_HIT, POOL_HIT, STORM_HIT, SHELL_HIT, HAIL_HIT] = [911, 912, 913, 914, 916];
const [SPRING, SLUSH_HIT] = [907, 917];
const STORM_SPELL = '903,"Storm",16';
const WEB_SPELL = '906,"Web",8';
const FROST_WARDEN: KnownBoss = {
  name: 'Frost Warden',
  mechanics: [
    { name: 'Hail', hits: [HAIL_HIT] },
    {
      name: 'Mark',
      signal: { kind: 'aura', on: 'player', spells: [MARK] },
      hits: [MARK_HIT],
    },
    {
      name: 'Pool',
      signal: { kind: 'ground', spells: [POOL] },
      hits: [POOL_HIT],
      avoidableBy: 'all',
    },
    {
      name: 'Storm',
      signal: { kind: 'cast', spells: [STORM], lasts: 20_000 },
      hits: [STORM_HIT],
    },
    {
      name: 'Icy Shell',
      signal: { kind: 'aura', on: 'enemy', spells: [SHELL] },
      hits: [SHELL_HIT],
    },
    { name: 'Curse', signal: { kind: 'aura', on: 'player', spells: [CURSE] } },
    { name: 'Web', signal: { kind: 'cast', on: 'player', spells: [WEB], lasts: 10_000 } },
    {
      name: 'Slush',
      signal: { kind: 'pool', leftBy: 'aura', spells: [CURSE] },
      hits: [SLUSH_HIT],
      avoidableBy: 'all',
    },
    { name: 'Warm Spring', signal: { kind: 'pool', leftBy: 'cast', spells: [SPRING] } },
  ],
};
const PHASES: readonly Phase[] = [
  { name: 'Ice' },
  { name: 'Shell', start: { kind: 'auraStart', spell: SHELL } },
  { name: 'Water', start: { kind: 'cast', spell: STORM } },
];

describe('findJournal', () => {
  const [PRIEST, DRUID] = ['Player-5001-0B0B0B0B', 'Player-5001-0C0C0C0C'];
  const NAMES = new Map([
    [MAGE, 'mage'],
    [WARLOCK, 'warlock'],
    [PRIEST, 'priest'],
    [DRUID, 'druid'],
  ]);
  const [mage, warlock, priest, druid] = [unit(MAGE), unit(WARLOCK), unit(PRIEST), unit(DRUID)];
  const [boss, queen] = [unit(BOSS), unit(OTHER_BOSS)];
  /** Two creatures of the same kind. Nobody sees them, because they only stand on the ground. */
  const [puddle, otherPuddle] = ['72', '73'].map((spawn) =>
    unit(`Creature-0-5001-3052-41-250009-00004D5E${spawn}`),
  ) as [string, string];

  /** Tells what happened in a fight that takes 60 seconds and starts at second 100. */
  function tell(lines: string[], known = FROST_WARDEN, end = WIPE) {
    const infos = [...NAMES.keys()].map((guid) => at(100, combatantInfo(guid, 1482)));
    const { fight } = readFight(at(100, START), ...infos, ...lines, at(160, end));
    return findJournal(fight, findOccurrences(fight, known), findPhases(fight, known));
  }

  /** Writes each line of the journal in short. It starts with the seconds after the pull. */
  function list(...parameters: Parameters<typeof tell>): string[] {
    return tell(...parameters).flatMap(({ lines }) => lines.map(write));
  }

  function write(line: JournalLine): string {
    const { time, killed } = line;
    const isMechanic = line.kind === 'mechanic';
    const cause = isMechanic ? line.mechanic.name : nameBlow(line.killingBlow);
    const parts = {
      on: isMechanic ? line.carriers : [],
      hit: isMechanic ? line.hit : [],
      stopped: isMechanic ? line.interruptedBy : [],
      killed: killed.map(playerOf),
      with: isMechanic ? line.diedWithIt.map(playerOf) : [],
    };
    const texts = Object.entries(parts)
      .filter(([, players]) => players.length > 0)
      .map(([name, players]) => [name, ...players.map((guid) => NAMES.get(guid))].join(' '));
    return [time / 1000, `${cause}${isMechanic ? '' : '!'}`, ...texts].join(', ');
  }

  function playerOf({ player }: Death): string {
    return player;
  }

  function nameBlow({ kind, spell, environment }: HealthChange): string {
    return kind === 'unknown' ? 'Unknown' : (spell?.name ?? environment ?? 'Melee');
  }

  function mark(second: number, player = mage): string {
    return at(second, aura('APPLIED', boss, player, MARK));
  }

  function unmark(second: number, player = mage): string {
    return at(second, aura('REMOVED', boss, player, MARK));
  }

  /** The spell has a name of its own, which a line only has if no mechanic is behind it. */
  function strike(second: number, spellId: number, player = mage, source = boss): string {
    return at(second, hit(source, player, {}, { spell: `${spellId.toString()},"Attack",16` }));
  }

  /** The spell takes the last health of the player, who dies a moment later. */
  function kill(second: number, spellId: number, player = mage, source = boss): string[] {
    const spell = `${spellId.toString()},"Attack",16`;
    return [
      at(second, hit(source, player, { health: 0 }, { spell })),
      at(second + 0.02, death(player)),
    ];
  }

  /** The player resists the spell. */
  function resist(second: number, spellId: number, player = mage): string {
    const spell = `${spellId.toString()},"Attack",16`;
    return at(second, `SPELL_MISSED,${boss},${player},${spell},RESIST,nil,120,ST`);
  }

  /** The enemy starts the cast 2 seconds before it finishes it. */
  function storm(second: number, source = boss): string[] {
    return [
      at(second - 2, castStart(source, STORM_SPELL)),
      at(second, cast(source, {}, { spell: STORM_SPELL })),
    ];
  }

  it('puts what a mechanic starts into one line until it pauses for more than 2 seconds', () => {
    const lines = [mark(110), mark(112, warlock), mark(114, priest), mark(116.1, druid)];
    expect(list(lines)).toEqual(['10, Mark, on mage warlock priest', '16.1, Mark, on druid']);
    // The same player gets it again.
    expect(list([mark(110), unmark(110.5), mark(111)])).toEqual(['10, Mark, on mage']);
  });

  it('tells whom a mechanic hit, but not each time, nor who carries it anyway', () => {
    const hits = [mage, warlock, priest, warlock].map((player, index) =>
      strike(111 + index, MARK_HIT, player),
    );
    expect(list([mark(110), ...hits])).toEqual(['10, Mark, on mage, hit warlock priest']);
  });

  it('leaves out whom an attack missed, unless that player should not have been in its way', () => {
    const storms = [...storm(112), strike(113, STORM_HIT), resist(113, STORM_HIT, warlock)];
    expect(list(storms)).toEqual(['10, Storm, hit mage']);
    expect(list([...storm(112), resist(113, STORM_HIT)])).toEqual(['10, Storm']);
    expect(list([resist(113, POOL_HIT)])).toEqual(['13, Pool, hit mage']);
  });

  it('has the hits of a mechanic without its mark, as the log can miss it', () => {
    expect(list([strike(111, MARK_HIT), strike(112, MARK_HIT, warlock)])).toEqual([
      '11, Mark, hit mage warlock',
    ]);
  });

  it('tells about something on the ground each time that it hits somebody', () => {
    const lines = [
      at(105, aura('APPLIED', puddle, puddle, POOL)),
      strike(110, POOL_HIT),
      strike(115, POOL_HIT, warlock),
      // It hit nobody for more than 5 seconds.
      strike(120.1, POOL_HIT, priest),
      // This one never hits anybody.
      at(140, aura('APPLIED', unit(OTHER_BOSS), unit(OTHER_BOSS), POOL)),
    ];
    expect(list(lines)).toEqual(['10, Pool, hit mage warlock', '20.1, Pool, hit priest']);
  });

  it('puts the hits of two on the ground into the same line', () => {
    const lines = [
      ...[puddle, otherPuddle].map((source) => at(105, aura('APPLIED', source, source, POOL))),
      strike(110, POOL_HIT, mage, puddle),
      strike(113, POOL_HIT, warlock, otherPuddle),
      strike(116, POOL_HIT, mage, puddle),
    ];
    expect(list(lines)).toEqual(['10, Pool, hit mage warlock']);
  });

  it('tells about a pool each time that it hits somebody, and not who left it', () => {
    const lines = [
      ...[at(105, aura('APPLIED', boss, mage, CURSE)), at(110, aura('REMOVED', boss, mage, CURSE))],
      ...[strike(120, SLUSH_HIT, warlock), strike(130, SLUSH_HIT, priest)],
    ];
    expect(list(lines)).toEqual([
      '5, Curse, on mage',
      '20, Slush, hit warlock',
      '30, Slush, hit priest',
    ]);
  });

  it('tells when a pool appeared that hurts nobody', () => {
    const springs = [105, 106, 120].map((second) =>
      at(second, cast(boss, {}, { spell: '907,"Warm Spring",8' })),
    );
    expect(list(springs)).toEqual(['5, Warm Spring', '20, Warm Spring']);
  });

  it('starts another line after 12 seconds of hits', () => {
    const lines = [0, 4, 8, 12, 12.1, 16].map((second) =>
      strike(110 + second, HAIL_HIT, second > 12 ? warlock : mage),
    );
    expect(list(lines)).toEqual(['10, Hail, hit mage', '22.1, Hail, hit warlock']);
  });

  it('starts another line after 12 seconds of casts, even without a pause', () => {
    const casts = [112, 114, 116, 118, 120, 122, 124, 126].flatMap((second) => storm(second));
    expect(list(casts)).toEqual(['10, Storm', '24, Storm']);
  });

  it('starts another line with what kills somebody more than 12 seconds after the first start', () => {
    const casts = [112, 114, 116, 118, 120, 122, 124].flatMap((second) => storm(second));
    expect(list([...casts, ...kill(124, STORM_HIT)])).toEqual([
      '10, Storm',
      '22, Storm, hit mage, killed mage',
    ]);
    const twice = [...kill(121, STORM_HIT), ...kill(123, STORM_HIT, warlock)];
    expect(list([...storm(112), ...storm(114), ...twice])).toEqual([
      '10, Storm',
      '12, Storm, hit mage warlock, killed mage warlock',
    ]);
    const early = [mark(110), mark(111, warlock), ...kill(115, MARK_HIT, warlock)];
    expect(list(early)).toEqual(['10, Mark, on mage warlock, killed warlock']);
    // The first hit does not kill, and the second one is too late for both marks, so these stay together.
    const marks = [mark(110), mark(111, warlock), strike(122.5, MARK_HIT, warlock)];
    expect(list([...marks, ...kill(130, MARK_HIT, warlock)])).toEqual([
      '10, Mark, on mage warlock',
      '30.02, Attack!, killed warlock',
    ]);
  });

  it('tells whom a mechanic killed, and who only died while they carried it', () => {
    const lines = [
      ...[mark(110), mark(110, warlock), mark(110, priest)],
      ...[...kill(113, MARK_HIT), unmark(113)],
      ...[...kill(114, 990, warlock), unmark(114, warlock)],
      // The mark was gone before.
      ...[unmark(115, priest), ...kill(115.1, 990, priest)],
    ];
    expect(list(lines)).toEqual([
      '10, Mark, on mage warlock priest, killed mage, with warlock',
      '15.12, Attack!, killed priest',
    ]);
  });

  it('tells at whom an enemy cast something that is no aura, and who died with it', () => {
    const lines = [
      at(110, castStart(boss, WEB_SPELL)),
      at(112, cast(boss, {}, { spell: WEB_SPELL, target: mage })),
      ...kill(116, 999),
      ...kill(116, 999, warlock),
    ];
    expect(list(lines)).toEqual(['10, Web, on mage, with mage', '16.02, Attack!, killed warlock']);
    // Somebody resurrects the mage, who dies again before the web would be over.
    expect(list([...lines, at(118, cast(mage)), ...kill(119, 998)])).toEqual([
      '10, Web, on mage, with mage',
      '16.02, Attack!, killed warlock',
      '19.02, Attack!, killed mage',
    ]);
  });

  it('knows which hit of a mechanic killed a player', () => {
    const storms = [...storm(112), strike(113, STORM_HIT), ...storm(122), ...kill(123, STORM_HIT)];
    expect(list(storms)).toEqual(['10, Storm, hit mage', '20, Storm, hit mage, killed mage']);
    const marks = [mark(110), mark(113, warlock), strike(115, MARK_HIT)];
    expect(list([...marks, ...kill(115, MARK_HIT, warlock)])).toEqual([
      '10, Mark, on mage',
      '13, Mark, on warlock, killed warlock',
    ]);
    expect(list([strike(113, HAIL_HIT), ...kill(113, POOL_HIT)])).toEqual([
      '13, Hail, hit mage',
      '13, Pool, hit mage, killed mage',
    ]);
    // Two enemies hit the same player at the same time, but only the second one kills.
    const both = [strike(116, STORM_HIT, mage, boss), ...kill(116, STORM_HIT, mage, queen)];
    expect(list([...storm(112), ...storm(115, queen), ...both])).toEqual([
      '10, Storm, hit mage',
      '13, Storm, hit mage, killed mage',
    ]);
  });

  it('prefers the mechanic that killed a player to one that the player carried', () => {
    const lines = [...storm(112), mark(113), ...kill(115, STORM_HIT)];
    expect(list(lines)).toEqual(['10, Storm, hit mage, killed mage', '13, Mark, on mage']);
  });

  it('takes the last mark if a player who dies has several', () => {
    const lines = [mark(105), at(115, aura('APPLIED', queen, mage, MARK))];
    expect(list([...lines, ...kill(116, 990)])).toEqual([
      '5, Mark, on mage',
      '15, Mark, on mage, with mage',
    ]);
    const curse = at(105, aura('APPLIED', boss, mage, CURSE));
    expect(list([mark(102, warlock), curse, mark(110), ...kill(112, 990)])).toEqual([
      '2, Mark, on warlock',
      '5, Curse, on mage',
      '10, Mark, on mage, with mage',
    ]);
    // The line of the mark is older than the curse, but this player only got the mark after it.
    const later = at(111, aura('APPLIED', boss, mage, CURSE));
    expect(list([mark(110, warlock), later, mark(112), ...kill(114, 990)])).toEqual([
      '10, Mark, on warlock mage, with mage',
      '11, Curse, on mage',
    ]);
  });

  it('does not blame a mark that a player only got after coming back', () => {
    expect(list([...kill(105, 990), mark(110)])).toEqual([
      '5.02, Attack!, killed mage',
      '10, Mark, on mage',
    ]);
  });

  it('gives a death more than 12 seconds after the start of a mechanic a line of its own', () => {
    const early = [...storm(112), ...kill(122, STORM_HIT)];
    expect(list(early)).toEqual(['10, Storm, hit mage, killed mage']);
    const late = [...storm(112), ...kill(122.1, STORM_HIT)];
    expect(list(late)).toEqual(['10, Storm, hit mage', '22.12, Attack!, killed mage']);
    expect(list([mark(110), ...kill(122.1, 990)])).toEqual([
      '10, Mark, on mage',
      '22.12, Attack!, killed mage',
    ]);
  });

  it('knows which mechanic killed somebody so late, but not if they only carried it', () => {
    const name = (lines: string[]) =>
      tell(lines).flatMap((chapter) =>
        chapter.lines
          .filter((line) => line.kind === 'death')
          .map(({ killer }) => [killer?.mechanic.name, killer?.spell.name]),
      );
    const marked = mark(110);
    // The log calls the mark Arcane Intellect, and what kills has another name.
    expect(name([marked, ...kill(122.1, MARK_HIT)])).toEqual([['Mark', 'Arcane Intellect']]);
    expect(name([marked, ...kill(122.1, 990)])).toEqual([[undefined, undefined]]);
  });

  it('puts deaths of the same into one line if they are close to each other', () => {
    const lines = [
      ...kill(110, 990, mage, puddle),
      ...kill(121, 990, warlock, otherPuddle),
      ...kill(125, 990, priest, puddle),
    ];
    expect(list(lines)).toEqual([
      '10.02, Attack!, killed mage warlock',
      '25.02, Attack!, killed priest',
    ]);
  });

  it('has a line of its own for each cause of death', () => {
    const [lava, drowning] = ['Lava', 'Drowning'].map(
      (cause) => `${cause},900,900,1,1,0,0,0,nil,nil,nil`,
    ) as [string, string];
    const suffer = (second: number, player: string, cause: string) => [
      at(
        second,
        `ENVIRONMENTAL_DAMAGE,${NOBODY},${player},${state(player, { health: 0 })},${cause}`,
      ),
      at(second, death(player)),
    ];
    const swing = (second: number, player: string, source: string) => [
      at(second, meleeLanded(source, player, {}, { health: 0 })),
      at(second, death(player)),
    ];
    const lines = [
      ...[...kill(110, 990), ...kill(111, 991, warlock), ...swing(112, priest, boss)],
      ...[...suffer(130, mage, lava), ...suffer(131, warlock, drowning)],
      ...[...swing(132, priest, NOBODY), at(133, death(druid))],
      // Two players whom an enemy controls.
      ...[...kill(150, 990, mage, warlock), ...kill(151, 990, priest, druid)],
    ];
    expect(list(lines)).toEqual([
      ...['10.02, Attack!, killed mage', '11.02, Attack!, killed warlock'],
      '12, Melee!, killed priest',
      ...['30, Lava!, killed mage', '31, Drowning!, killed warlock'],
      ...['32, Melee!, killed priest', '33, Unknown!, killed druid'],
      ...['50.02, Attack!, killed mage', '51.02, Attack!, killed priest'],
    ]);
  });

  it('has a player twice who came back and died again', () => {
    const lines = [...kill(110, HAIL_HIT), strike(112, HAIL_HIT), ...kill(114, HAIL_HIT)];
    expect(list(lines)).toEqual(['10, Hail, hit mage, killed mage mage']);
  });

  it('tells who stopped a cast, and nothing about one that just ended', () => {
    const lines = [
      at(110, castStart(boss, STORM_SPELL)),
      at(110.5, castStart(queen, STORM_SPELL)),
      at(111, interrupt(mage, boss, STORM_SPELL)),
      at(112.5, cast(queen, {}, { spell: STORM_SPELL })),
      at(130, castStart(boss, STORM_SPELL)),
    ];
    expect(list(lines)).toEqual(['10, Storm, stopped mage', '10.5, Storm']);
  });

  it('has a player once who stopped two casts', () => {
    const lines = [boss, queen].flatMap((source, index) => [
      at(110 + index, castStart(source, STORM_SPELL)),
      at(110.5 + index, interrupt(mage, source, STORM_SPELL)),
    ]);
    expect(list(lines)).toEqual(['10, Storm, stopped mage']);
  });

  it('only has the deaths if the site knows nothing about the boss', () => {
    const lines = [mark(110), strike(111, HAIL_HIT, warlock), ...kill(112, MARK_HIT)];
    const chapters = tell(lines, { name: 'Ice Queen', mechanics: [] });
    expect(chapters.map(({ phase }) => phase)).toEqual([undefined]);
    expect(chapters.flatMap((chapter) => chapter.lines.map(write))).toEqual([
      '12.02, Attack!, killed mage',
    ]);
  });

  describe('with phases', () => {
    const KNOWN = { ...FROST_WARDEN, phases: PHASES };

    /** The phases with their lines. */
    function listByPhase(lines: string[], known: KnownBoss = KNOWN, end?: string) {
      return tell(lines, known, end).map(({ phase, lines: told }) => [
        phase?.name,
        ...told.map(write),
      ]);
    }

    const shell = (second: number, source = boss) =>
      at(second, aura('APPLIED', source, source, SHELL));

    it('has a chapter for each phase, up to the last death', () => {
      const lines = [mark(105), shell(110), mark(110, warlock), ...kill(160, 990)];
      expect(listByPhase(lines)).toEqual([
        ['Ice', '5, Mark, on mage'],
        ['Shell', '10, Mark, on warlock', '60, Attack!, killed mage'],
      ]);
    });

    it('leaves out a line that only has what the heading already tells', () => {
      const lines = [shell(110), shell(114, queen), ...storm(122), ...storm(132, queen)];
      expect(listByPhase(lines, KNOWN, KILL)).toEqual([
        ['Ice'],
        ['Shell', '14, Icy Shell'],
        // The phase does not have the name of what starts it.
        ['Water', '20, Storm', '30, Storm'],
      ]);
    });

    it('has a line for what starts a phase if it hit somebody', () => {
      const lines = [shell(110), strike(111, SHELL_HIT)];
      expect(listByPhase(lines, KNOWN, KILL)).toEqual([
        ['Ice'],
        ['Shell', '10, Icy Shell, hit mage'],
      ]);
    });

    it('has a chapter without a phase for what happened before the first one', () => {
      const later = PHASES.slice(1);
      expect(listByPhase([mark(105), shell(110)], { ...FROST_WARDEN, phases: later })).toEqual([
        [undefined, '5, Mark, on mage'],
        ['Shell'],
      ]);
    });
  });
});
