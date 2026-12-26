import { findPositions } from './find-positions';
import {
  at,
  BOSS,
  cast,
  castStart,
  hit,
  KILL,
  MAGE,
  START,
  unit,
  WARLOCK,
  WOLF,
} from './testing/invented-log';
import { readFight } from './testing/read-fight';

describe('findPositions', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  it('finds the players that something happens to and those who do something', () => {
    const { fight } = readFight(
      at(100, START),
      at(101, hit(boss, mage, { x: 10, y: -20.5 })),
      at(102, castStart(mage)),
      at(103, cast(warlock, { x: 11.25, y: -30 })),
      at(110, KILL),
    );
    expect(findPositions(fight)).toEqual([
      { x: 10, y: -20.5 },
      { x: 11.25, y: -30 },
    ]);
  });

  it('leaves out pets and enemies', () => {
    const { fight } = readFight(
      at(100, START),
      at(101, hit(mage, boss, { x: 50, y: 60 })),
      at(102, hit(boss, unit(WOLF, '0x1112'), { x: 70, y: 80, owner: MAGE })),
      at(110, KILL),
    );
    expect(findPositions(fight)).toEqual([]);
  });
});
