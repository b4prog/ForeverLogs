import { findRecorder } from './find-recorder';
import { at, BOSS, cast, hit, KILL, MAGE, START, unit, WARLOCK } from './testing/invented-log';
import { readFight } from './testing/read-fight';

describe('findRecorder', () => {
  function find(...lines: string[]): string | undefined {
    return findRecorder(readFight(at(100, START), ...lines, at(160, KILL)).fight);
  }

  it('finds the player who recorded the log, whatever happened first', () => {
    const recorder = unit(WARLOCK, '0x511');
    expect(find(at(101, cast(unit(MAGE))), at(102, cast(recorder)))).toBe(WARLOCK);
    expect(find(at(101, hit(unit(BOSS), recorder)))).toBe(WARLOCK);
  });

  it('finds nobody if the fight has nothing about that player', () => {
    expect(find(at(101, cast(unit(MAGE))))).toBeUndefined();
  });
});
