import {
  BOSS,
  cast,
  heal,
  hit,
  MAGE,
  melee,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { after, inventRaid } from '../player-analysis/testing/invented-raid';
import { groupEvents } from './player-events';

describe('groupEvents', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  it('lists what somebody did to a player and what shows the state of the player', () => {
    const { fight } = inventRaid(
      [
        after(1, melee(boss, mage)),
        after(2, heal(warlock, mage)),
        after(3, cast(mage)),
        after(4, hit(mage, boss)),
        after(5, hit(boss, warlock)),
      ],
      { fighting: [] },
    );
    const groups = groupEvents(fight);
    // The first event of a fight is its start.
    expect(groups.get(MAGE)).toEqual([
      { time: 1000, index: 1, event: fight.events[1] },
      { time: 2000, index: 2, event: fight.events[2] },
      { time: 3000, index: 3, event: fight.events[3] },
    ]);
    expect(groups.get(WARLOCK)?.map(({ index }) => index)).toEqual([5]);
    expect(groups.has(BOSS)).toBe(false);
  });
});
