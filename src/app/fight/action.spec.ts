import type { Fight } from '../combat-log/fight';
import {
  at,
  BOSS,
  cast,
  castStart,
  combatantInfo,
  debuff,
  dispel,
  FROSTBOLT,
  interrupt,
  KILL,
  MAGE,
  START,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { SLOW_CASTS } from '../mechanics/testing/slow-casts';
import { type Action, listCasts, listDispels, listInterrupts } from './action';

const FIREBALL = '133,"Fireball",4';

describe('The actions of a fight', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  /** A fight that takes 60 seconds and starts at second 100. */
  function fight(...lines: string[]): Fight {
    const raid = [MAGE, WARLOCK].map((guid) => at(100, combatantInfo(guid, 1482)));
    return readFight(at(100, START), ...raid, ...lines, at(160, KILL)).fight;
  }

  /** The source finishes a spell on the target. */
  function finish(source: string, spell: string, target?: string): string {
    return cast(source, {}, { spell, target });
  }

  /** The most important parts, with the times in seconds after the pull. */
  function summarize(actions: Action[]) {
    return actions.map(({ from, time, isDone, player, source, target, spell, tool }) => ({
      times: [from / 1000, time / 1000],
      isDone,
      player,
      source: source?.guid,
      target: target?.guid,
      names: [spell.name, ...(tool ? [tool.name] : [])],
    }));
  }

  it('are the casts of the raid or those of its enemies', () => {
    const found = fight(
      at(110, castStart(mage)),
      at(112, finish(mage, FROSTBOLT, boss)),
      at(115, castStart(mage, FIREBALL)),
      at(120, finish(boss, FIREBALL, warlock)),
    );
    expect(summarize(listCasts(found, false))).toEqual([
      { times: [10, 12], isDone: true, player: MAGE, target: BOSS, names: ['Frostbolt'] },
      { times: [15, 15], isDone: false, player: MAGE, names: ['Fireball'] },
    ]);
    expect(summarize(listCasts(found, true))).toEqual([
      { times: [20, 20], isDone: true, source: BOSS, target: WARLOCK, names: ['Fireball'] },
    ]);
  });

  it.each(SLOW_CASTS)(
    'have the whole cast of spell %i of encounter %i',
    (id, encounterId, time) => {
      const spell = `${id.toString()},"Long Winter",16`;
      const lines = [at(110, castStart(boss, spell)), at(110 + time, finish(boss, spell))];
      const found = { ...fight(...lines), encounterId };
      expect(summarize(listCasts(found, true))).toEqual([
        { times: [10, 10 + time], isDone: true, source: BOSS, names: ['Long Winter'] },
      ]);
    },
  );

  it('are the interrupts of the raid, with the casts of the same spells that it did not stop', () => {
    const found = fight(
      at(105, castStart(boss)),
      at(107, finish(boss, FROSTBOLT, mage)),
      at(110, castStart(boss)),
      at(111, interrupt(warlock, boss)),
      // The boss stopped this one by itself.
      at(115, castStart(boss)),
      at(116, castStart(boss, FIREBALL)),
      // The raid never interrupted this spell.
      at(120, finish(boss, FIREBALL)),
      // Somebody only stopped this one after its start, as a channel.
      at(130, finish(boss, FROSTBOLT)),
      at(131, interrupt(mage, boss)),
      // Nobody has to interrupt what the raid casts.
      at(140, finish(mage, FROSTBOLT)),
    );
    const names = ['Frostbolt', 'Kick'];
    expect(summarize(listInterrupts(found, false))).toEqual([
      { times: [5, 7], isDone: false, target: BOSS, names: ['Frostbolt'] },
      { times: [10, 11], isDone: true, player: WARLOCK, target: BOSS, names },
      { times: [30, 31], isDone: true, player: MAGE, target: BOSS, names },
    ]);
    expect(listInterrupts(found, true)).toEqual([]);
  });

  it('are the interrupts of the enemies, without the casts that they did not stop', () => {
    const found = fight(
      at(105, finish(mage, FROSTBOLT)),
      at(110, castStart(mage)),
      at(111, interrupt(boss, mage)),
    );
    expect(summarize(listInterrupts(found, true))).toEqual([
      {
        times: [10, 11],
        isDone: true,
        source: BOSS,
        target: MAGE,
        names: ['Frostbolt', 'Kick'],
      },
    ]);
    expect(listInterrupts(found, false)).toEqual([]);
  });

  it('are the dispels of the raid or those of its enemies', () => {
    const found = fight(
      at(105, debuff('APPLIED', boss, warlock)),
      at(109, debuff('REMOVED', boss, warlock)),
      at(110, debuff('APPLIED', boss, mage)),
      at(114, dispel(warlock, mage)),
      at(114, debuff('REMOVED', boss, mage)),
      at(120, debuff('APPLIED', mage, boss)),
      at(121, dispel(boss, boss)),
      at(121, debuff('REMOVED', mage, boss)),
    );
    const names = ['Sunder Armor', 'Cleanse'];
    expect(summarize(listDispels(found, false))).toEqual([
      { times: [5, 9], isDone: false, target: WARLOCK, names: ['Sunder Armor'] },
      { times: [10, 14], isDone: true, player: WARLOCK, target: MAGE, names },
    ]);
    expect(summarize(listDispels(found, true))).toEqual([
      { times: [20, 21], isDone: true, source: BOSS, target: BOSS, names },
    ]);
  });
});
