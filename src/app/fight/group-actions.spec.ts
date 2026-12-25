import type { Player } from '../combat-log/fight';
import { BOSS, MAGE, OTHER_BOSS } from '../combat-log/testing/invented-log';
import type { Action } from './action';
import { addUpActions, describeAction, describeTarget, nameAction } from './group-actions';
import type { Grouping } from './group-hits';

describe('The groups of actions', () => {
  const boss = { guid: BOSS, name: 'Frost Warden', flags: 0xa48, raidFlags: 0 };
  const mage = { guid: MAGE, name: 'Ilvara-Dawnwhisper-Normal-EU', flags: 0x512, raidFlags: 0 };
  const players = new Map<string, Player>([[MAGE, mage]]);
  const [frostbolt, kick] = [
    { id: 116, name: 'Frostbolt', school: 16 },
    { id: 1769, name: 'Kick', school: 1 },
  ];
  const byRaid = { who: 'player', whom: 'target' } as const;
  const byEnemies = { who: 'source', whom: 'player' } as const;

  function action(changes: Partial<Action> = {}): Action {
    return { time: 5000, from: 5000, isDone: true, spell: frostbolt, ...changes };
  }

  it('are the targets, which are the players for what the enemies do', () => {
    const nameOf = (
      changes: Partial<Action>,
      grouping: Grouping,
      side: typeof byRaid | typeof byEnemies,
    ) => nameAction(action(changes), grouping, side, players).name;
    expect(nameOf({ player: MAGE, target: boss }, 'target', byRaid)).toBe('Frost Warden');
    expect(nameOf({ player: MAGE, target: boss }, 'player', byRaid)).toBe('Ilvara Dawnwhisper');
    expect(nameOf({ source: boss, target: mage }, 'player', byEnemies)).toBe('Ilvara Dawnwhisper');
    expect(nameOf({ source: boss, target: mage }, 'source', byEnemies)).toBe('Frost Warden');
    expect(nameOf({ source: boss }, 'player', byEnemies)).toBe('No target');
    expect(nameOf({ player: MAGE }, 'target', byRaid)).toBe('No target');
    expect(nameOf({ target: mage }, 'source', byEnemies)).toBe('Unknown');
  });

  it.each<[string, Grouping[], Partial<Action>]>([
    ['Frostbolt on Frost Warden by Ilvara Dawnwhisper', [], { player: MAGE, target: boss }],
    ['on Frost Warden', ['ability', 'player'], { player: MAGE, target: boss }],
    ['Frostbolt by Ilvara Dawnwhisper', ['target'], { player: MAGE, target: boss }],
    ['by Ilvara Dawnwhisper with Kick', ['ability', 'target'], { player: MAGE, tool: kick }],
    ['Frostbolt', ['player'], { player: MAGE }],
    ['', ['ability'], {}],
  ])('describe an action as "%s" if the visitor knows %j', (text, known, changes) => {
    const view = { preposition: 'on' } as const;
    expect(describeAction(action(changes), view, byRaid, new Set(known), players)).toBe(text);
  });

  it('name the enemy who did it, if the log does', () => {
    const describe = (changes: Partial<Action>) =>
      describeAction(
        action({ target: mage, ...changes }),
        { preposition: 'from' },
        byEnemies,
        new Set(['ability']),
        players,
      );
    expect(describe({ source: boss })).toBe('from Ilvara Dawnwhisper by Frost Warden');
    expect(describe({})).toBe('from Ilvara Dawnwhisper');
  });

  it('complete a sentence with the target', () => {
    const view = { preposition: 'from' } as const;
    expect(describeTarget(undefined, view)).toBe('');
    expect(describeTarget({ id: OTHER_BOSS, name: 'Ice Queen' }, view)).toBe(' from Ice Queen');
    expect(describeTarget({ id: 'none', name: 'No target' }, view)).toBe(' without a target');
  });

  it('count what was done and what was not in a part of the fight', () => {
    const actions = [
      action({ time: 9999, from: 0 }),
      action({ time: 10_000, from: 4000 }),
      action({ time: 12_000, from: 9000, isDone: false }),
      action({ time: 15_000, from: 14_000 }),
      action({ time: 20_000 }),
    ];
    expect(addUpActions(actions, { from: 10, to: 20 }, 60_000)).toEqual({
      count: 2,
      undone: 1,
      averageTime: 3.5,
    });
    expect(addUpActions(actions, { from: 30, to: 40 }, 60_000)).toEqual({
      count: 0,
      undone: 0,
      averageTime: 0,
    });
  });
});
