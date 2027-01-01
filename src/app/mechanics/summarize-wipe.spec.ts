import {
  at,
  aura,
  BOSS,
  combatantInfo,
  death,
  hit,
  IMP,
  KILL,
  meleeLanded,
  START,
  unit,
  WIPE,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { findJournal, type JournalLine } from './find-journal';
import { findOccurrences } from './find-occurrences';
import type { KnownBoss } from './mechanic';
import { summarizeWipe } from './summarize-wipe';

const [MARK, MARK_HIT, HAIL_HIT, OTHER_HIT] = [901, 911, 912, 990];
const FROST_WARDEN: KnownBoss = {
  name: 'Frost Warden',
  mechanics: [
    { name: 'Mark', signal: { kind: 'aura', on: 'player', spells: [MARK] }, hits: [MARK_HIT] },
    { name: 'Hail', hits: [HAIL_HIT] },
  ],
};

describe('summarizeWipe', () => {
  const [boss, imp] = [unit(BOSS), unit(IMP)];

  /** The players of these tests only have numbers. */
  function player(number: number): string {
    return `Player-5001-${number.toString().padStart(8, '0')}`;
  }

  /** The hail takes the last health of a player, or another spell. */
  function kill(second: number, number: number, spellId = HAIL_HIT): string[] {
    const [spell, victim] = [`${spellId.toString()},"Attack",16`, unit(player(number))];
    return [at(second, hit(boss, victim, { health: 0 }, { spell })), at(second, death(victim))];
  }

  function swing(second: number, number: number, source = boss): string[] {
    const victim = unit(player(number));
    return [at(second, meleeLanded(source, victim, {}, { health: 0 })), at(second, death(victim))];
  }

  function mark(second: number, number: number): string {
    return at(second, aura('APPLIED', boss, unit(player(number)), MARK));
  }

  /** The hail kills a player at each of these times, from this player on. */
  function hail(first: number, ...seconds: number[]): string[] {
    return seconds.flatMap((second, index) => kill(second, first + index));
  }

  /** Summarizes a fight that starts at second 100, with 10 players if it is no other number. */
  function summarize(
    lines: readonly string[],
    { end = [at(300, WIPE)], known = FROST_WARDEN, raidSize = 10 } = {},
  ) {
    const infos = Array.from({ length: raidSize }, (_, index) =>
      at(100, combatantInfo(player(index + 1), 1482)),
    );
    const { fight } = readFight(at(100, START), ...infos, ...lines, ...end);
    return summarizeWipe(fight, findJournal(fight, findOccurrences(fight, known), []));
  }

  /** The mechanic, or else who killed the players and how. */
  function nameLine(line: JournalLine): string {
    const time = `at ${(line.time / 1000).toString()}`;
    if (line.kind === 'mechanic') {
      return `${line.mechanic.name} ${time}`;
    }
    const { spell, source } = line.killingBlow;
    const blow = `${spell?.name ?? 'Melee'} from ${source?.name ?? 'nobody'}`;
    return `${line.killer ? `Late ${line.killer.mechanic.name}` : blow} ${time}`;
  }

  /** Writes a summary in short, with all times in seconds after the pull. */
  function write(...parameters: Parameters<typeof summarize>): string[] {
    const { collapse, causes = [] } = summarize(...parameters) ?? {};
    const costs = causes.map(({ line, lives }) => `${nameLine(line)}: ${lives.toString()}`);
    if (!collapse) {
      return costs;
    }
    const { from, to, players, start } = collapse;
    const times = [from, to].map((time) => time / 1000).join('-');
    return [`${times}, ${players.toString()} players, ${nameLine(start)}`, ...costs];
  }

  it('tells what cost lives before the raid fell apart, and what that started with', () => {
    const lines = [
      ...[mark(110, 1), mark(110, 2), ...kill(112, 1, MARK_HIT), ...kill(115, 2, MARK_HIT)],
      ...hail(3, 131),
      ...[mark(140, 4), ...kill(143, 4, MARK_HIT)],
      ...hail(5, 160, 162, 170, 180, 181),
    ];
    expect(write(lines)).toEqual([
      '60-81, 5 players, Hail at 60',
      ...['Mark at 10: 3', 'Hail at 31: 1'],
    ]);
  });

  it('gives nothing for a kill, for a try without an end, or if nobody died', () => {
    // Without an end, the fight goes on until the last event of a boss.
    const lines = [...hail(1, 160, 162, 170, 180, 181), at(200, hit(unit(player(6)), boss))];
    expect(summarize(lines)).toBeDefined();
    expect(summarize(lines, { end: [at(300, KILL)] })).toBeUndefined();
    expect(summarize(lines, { end: [] })).toBeUndefined();
    expect(summarize([mark(110, 1)])).toBeUndefined();
  });

  it.each([
    [15, ['11-64, 6 players, Hail at 11']],
    [15.1, ['26.1-64.1, 5 players, Hail at 26.1', 'Hail at 11: 1']],
  ])(
    'goes back from the last death to a pause that is longer than 15 seconds: %s',
    (pause, text) => {
      const second = 111 + pause;
      const later = [second, second + 9, second + 18, second + 28, second + 38];
      expect(write(hail(1, 111, ...later))).toEqual(text);
    },
  );

  it.each([
    [6, ['Hail at 11: 8']],
    [7, ['11-60, 8 players, Hail at 11']],
  ])(
    'goes back over any pause with less than a quarter of 8 players left: %s died',
    (dead, text) => {
      const times = Array.from({ length: 8 }, (_, index) => (index < dead ? 111 : 153) + index);
      expect(write(hail(1, ...times), { raidSize: 8 })).toEqual(text);
    },
  );

  it('knows that a player was back before a pause who dies again after it', () => {
    const lines = [...hail(1, 111, 112, 113, 114, 115, 116, 117, 118), ...hail(8, 163, 164)];
    expect(write(lines)).toEqual(['Hail at 11: 10']);
  });

  it('only falls apart if at least half of the raid dies then', () => {
    const lines = [...kill(110, 1, OTHER_HIT), ...hail(2, 160, 162, 164, 166, 168)];
    const blow = 'Attack from Frost Warden at 10: 1';
    expect(write(lines)).toEqual(['60-68, 5 players, Hail at 60', blow]);
    expect(write(lines, { raidSize: 11 })).toEqual(['Hail at 60: 5', blow]);
  });

  it('does not fall apart if a single player dies, however small the raid is', () => {
    expect(write(hail(1, 110), { raidSize: 1 })).toEqual(['Hail at 10: 1']);
    expect(write(hail(1, 110), { raidSize: 2 })).toEqual(['Hail at 10: 1']);
    expect(write(hail(1, 110, 111), { raidSize: 2 })).toEqual(['10-11, 2 players, Hail at 10']);
  });

  it('has what cost the most lives first, or else what cost the first one', () => {
    const lines = [
      ...[...swing(110, 1), ...kill(111, 2, OTHER_HIT), ...hail(3, 112)],
      ...[...hail(4, 130), ...kill(150, 5, OTHER_HIT), ...swing(170, 6, imp)],
    ];
    expect(write(lines)).toEqual([
      ...['Attack from Frost Warden at 11: 2', 'Hail at 12: 2'],
      ...['Melee from Frost Warden at 10: 1', 'Melee from Imp at 70: 1'],
    ]);
  });

  it('counts a death for the mechanic that killed the player, however late', () => {
    const early = [mark(110, 1), ...kill(130, 1, MARK_HIT)];
    const lines = [...early, mark(150, 2), ...kill(151, 2, MARK_HIT)];
    expect(write(lines)).toEqual(['Late Mark at 30: 2']);
  });

  it('counts who died with a mark, but only as long as the journal has them in its line', () => {
    const lines = [mark(110, 1), ...swing(115, 1), mark(130, 2), ...swing(145, 2)];
    expect(write(lines)).toEqual(['Mark at 10: 1', 'Melee from Frost Warden at 45: 1']);
  });

  it('does not count what started before the raid fell apart, but was the first to kill then', () => {
    const lines = [...swing(110, 1), mark(122, 2), ...kill(126, 2, MARK_HIT)];
    expect(write([...lines, ...hail(3, 128, 130, 132, 134)])).toEqual([
      '26-34, 5 players, Mark at 22',
      'Melee from Frost Warden at 10: 1',
    ]);
  });

  it('starts with the first death, even if the line of a later one is above it', () => {
    const lines = [mark(122, 1), ...hail(2, 126), ...kill(129, 1, MARK_HIT)];
    expect(write([...lines, ...hail(3, 131, 133, 135)])).toEqual(['26-35, 5 players, Hail at 26']);
  });

  it('counts each life of a player who came back, but the player only once', () => {
    const twice = [...hail(1, 110), ...hail(1, 114)];
    expect(write(twice)).toEqual(['Hail at 10: 2']);
    const end = hail(1, 160, 162, 164, 166);
    expect(write([...end, ...hail(1, 168)])).toEqual(['Hail at 60: 5']);
    expect(write([...end, ...hail(1, 168), ...hail(5, 170)])).toEqual([
      '60-70, 5 players, Hail at 60',
    ]);
  });

  it('knows what killed the players of any boss', () => {
    const lines = [...kill(110, 1, MARK_HIT), ...swing(130, 2), ...kill(150, 3, MARK_HIT)];
    expect(write(lines, { known: { name: 'Ice Queen', mechanics: [] } })).toEqual([
      'Attack from Frost Warden at 10: 2',
      'Melee from Frost Warden at 30: 1',
    ]);
  });
});
