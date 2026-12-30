import type { HealthChange } from '../combat-log/find-deaths';
import { BOSS } from '../combat-log/testing/invented-log';
import { inventSpell } from '../combat-log/testing/invented-spell';
import type { JournalLine } from '../mechanics/find-journal';
import type { Cause, Collapse } from '../mechanics/summarize-wipe';
import { NO_SPELL } from '../spell-icon/no-spell';
import { describeWipe } from './describe-wipe';

describe('describeWipe', () => {
  const [BOMB, BREATH] = [inventSpell('Frost Bomb'), inventSpell('Frost Breath')];
  const NOTHING_BEFORE = 'Nobody died before that.';

  /** The line of a mechanic, a number of seconds after the pull. */
  function cast(second: number, spell = BOMB): JournalLine {
    return {
      ...{ kind: 'mechanic', time: 1000 * second, mechanic: { name: 'Bomb' }, spell },
      ...{ carriers: [], hit: [], interruptedBy: [], killed: [], diedWithIt: [] },
    };
  }

  /** The line of a death that is in no line of a mechanic. */
  function die(blow: Partial<HealthChange>, killerSpell?: typeof BOMB): JournalLine {
    const killingBlow = { kind: 'damage', time: 0, amount: 1000, ...blow } as HealthChange;
    const killer = killerSpell && { mechanic: { name: 'Bomb' }, spell: killerSpell };
    return { kind: 'death', time: 40_000, killingBlow, killed: [], killer };
  }

  function cost(lives: number, line = cast(10)): Cause {
    return { line, lives };
  }

  /** At 3:25, for 37 seconds. */
  function fallApart(fields: Partial<Collapse> = {}): Collapse {
    return { from: 205_900, to: 242_800, players: 12, start: cast(202), ...fields };
  }

  function describe(causes: Cause[], collapse?: Collapse) {
    return describeWipe({ collapse, causes }, new Map());
  }

  /** Each sentence, with the names and the numbers in it. */
  function write(...parameters: Parameters<typeof describe>): string[] {
    return describe(...parameters).map(({ words, causes }) =>
      [words, ...causes.map(({ name, lives }) => [name, lives].join(' ').trim())].join(' / '),
    );
  }

  it('tells when the raid fell apart, how that started, and what cost lives before', () => {
    expect(write([cost(6), cost(2, cast(20, BREATH))], fallApart())).toEqual([
      'From 3:25 on, the raid fell apart: 12 players died within 37 seconds. It started with / Frost Bomb',
      'Before that, these cost 8 lives: / Frost Bomb 6 / Frost Breath 2',
    ]);
  });

  it.each([
    [[], NOTHING_BEFORE],
    [[cost(1)], 'Before that, this cost a life: / Frost Bomb'],
    [[cost(5)], 'Before that, this cost 5 lives: / Frost Bomb'],
  ])('only has a number next to a name if there are several names', (causes, text) => {
    expect(write(causes, fallApart())[1]).toBe(text);
  });

  it.each([
    [[cost(1)], 'This cost a life: / Frost Bomb'],
    [[cost(5)], 'This cost 5 lives: / Frost Bomb'],
    [[cost(1), cost(1, cast(20, BREATH))], 'These cost 2 lives: / Frost Bomb 1 / Frost Breath 1'],
  ])('tells about the whole try if the raid did not fall apart', (causes, text) => {
    expect(write(causes)).toEqual([text]);
  });

  it.each([
    [0, '1 second'],
    [1400, '1 second'],
    [1500, '2 seconds'],
  ])('rounds how long it took to whole seconds, but not to nothing: %s', (length, text) => {
    const [sentence] = write([], fallApart({ from: 60_000, to: 60_000 + length }));
    expect(sentence).toContain(
      `From 1:00 on, the raid fell apart: 12 players died within ${text}.`,
    );
  });

  it('has the icon and the time of the line that has the first life', () => {
    const [start, before] = describe([cost(6), cost(2, cast(20, BREATH))], fallApart());
    expect(start?.causes).toMatchObject([{ spellId: BOMB.id, time: 202_000 }]);
    expect(before?.causes).toMatchObject([
      { spellId: BOMB.id, time: 10_000 },
      { spellId: BREATH.id, time: 20_000 },
    ]);
  });

  it('has the name of the mechanic for a late death, and of the blow for any other', () => {
    const source = { guid: BOSS, name: 'Frost Warden', flags: 0, raidFlags: 0 };
    const name = (line: JournalLine) => describe([cost(1, line)])[0]?.causes[0];
    expect(name(die({ spell: BREATH, source }, BOMB))).toMatchObject({
      name: 'Frost Bomb',
      spellId: BOMB.id,
    });
    expect(name(die({ spell: BREATH, source }))).toMatchObject({
      name: 'Frost Breath from Frost Warden',
      spellId: BREATH.id,
    });
    expect(name(die({ source }))).toMatchObject({
      name: 'Melee from Frost Warden',
      spellId: NO_SPELL,
      time: 40_000,
    });
  });
});
