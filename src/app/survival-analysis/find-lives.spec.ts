import {
  BOSS,
  cast,
  combatantInfo,
  death,
  hit,
  MAGE,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { after, inSeconds } from '../player-analysis/testing/invented-raid';
import type { PlayerLife } from './find-lives';
import { survive } from './testing/invented-survival';

describe('findLives', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
  const KILLED = { health: 0 };
  const REBIRTH = `SPELL_RESURRECT,${warlock},${mage},20484,"Rebirth",8`;

  /** From when to when each life was, in seconds after the pull. */
  function times(lives: readonly PlayerLife[]) {
    return lives.map(({ from, to }) => [from.time / 1000, to.time / 1000]);
  }

  it('has a single life for a player who never died', () => {
    const { lives, dead, alive, deaths } = survive(after(5, hit(boss, mage)));
    expect(times(lives)).toEqual([[0, 60]]);
    expect(lives[0]?.death).toBeUndefined();
    expect(lives[0]?.from.index).toBe(-1);
    expect(deaths).toEqual([]);
    expect(dead).toEqual([]);
    expect(inSeconds(alive)).toEqual([[0, 60]]);
  });

  it('does not take an offer for a return', () => {
    const { lives, dead } = survive(
      after(10, hit(boss, mage, KILLED)),
      after(10.1, death(mage)),
      after(20, REBIRTH),
    );
    expect(times(lives)).toEqual([[0, 10.1]]);
    expect(inSeconds(dead)).toEqual([[10.1, 60]]);
  });

  it('starts the next life with the first event that shows some health', () => {
    const { lives, dead, alive } = survive(
      after(10, hit(boss, mage, KILLED)),
      after(10.1, death(mage)),
      after(20, REBIRTH),
      after(22, cast(mage, KILLED)),
      after(24, cast(mage, { health: 300 })),
      after(26, REBIRTH),
    );
    expect(times(lives)).toEqual([
      [0, 10.1],
      [24, 60],
    ]);
    expect(lives[1]?.offers).toEqual([
      {
        time: 20_000,
        index: expect.any(Number) as unknown,
        spell: { id: 20_484, name: 'Rebirth', school: 8 },
        source: expect.objectContaining({ guid: WARLOCK }) as unknown,
      },
    ]);
    expect(inSeconds(dead)).toEqual([[10.1, 24]]);
    expect(inSeconds(alive)).toEqual([
      [0, 10.1],
      [24, 60],
    ]);
  });

  it('keeps two deaths apart without any event in between', () => {
    const { lives, dead } = survive(
      after(10, hit(boss, mage, KILLED)),
      ...[after(10.1, death(mage)), after(30, death(mage))],
    );
    expect(times(lives)).toEqual([
      [0, 10.1],
      [30, 30],
    ]);
    expect(lives.every((life) => life.death)).toBe(true);
    expect(inSeconds(dead)).toEqual([
      [10.1, 30],
      [30, 60],
    ]);
  });

  it('knows that the hit that kills again shows a return', () => {
    const { lives } = survive(
      after(10, hit(boss, mage, KILLED)),
      after(10.1, death(mage)),
      after(30, hit(boss, mage, KILLED, { amount: 900, overkill: 300 })),
      after(30.1, death(mage)),
    );
    expect(times(lives)).toEqual([
      [0, 10.1],
      [30, 30.1],
    ]);
  });

  it('does not take the spirit of a priest for a return', () => {
    // The ID of the specialization tells the class.
    const spirit = { health: 1000, power: '0,500,500,0' };
    const { lives } = survive(
      after(0, combatantInfo(MAGE, 1487)),
      after(10, hit(boss, mage, KILLED)),
      after(10.1, death(mage)),
      after(12, cast(mage, spirit)),
      after(25, death(mage)),
    );
    expect(times(lives)).toEqual([[0, 10.1]]);
  });
});
