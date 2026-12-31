import type { Moment, Result } from './finding';
import { measurePeriods, overlapPeriods } from './period';
import type { PlayerRecord } from './player-record';

/** What happens after the raid fell apart does not count, because the try was lost by then. */
export function checkDead({ raid, lives }: PlayerRecord): Result {
  const allDeaths = lives.filter(({ hasDied }) => hasDied);
  const deaths = allDeaths.filter(({ end }) => end < raid.collapse);
  const time = [{ from: 0, to: raid.collapse }];
  const periods = overlapPeriods(
    deaths.map((life) => ({
      from: life.end,
      to: lives[lives.indexOf(life) + 1]?.start ?? raid.duration,
    })),
    time,
  );
  const value = measurePeriods(periods) / Math.max(1, raid.collapse);
  return { value, done: deaths.length, possible: allDeaths.length, periods, time };
}

/** Compares the player with the rest of the raid, because no raid avoids all of it. */
export function checkAvoidable({ raid, guid }: PlayerRecord): Result | undefined {
  if (!raid.avoidable) {
    return undefined;
  }
  const { hits, damage } = raid.avoidable;
  const own = hits.filter(({ player }) => player === guid);
  const average = hits.length / Math.max(1, raid.fight.players.length);
  const moments = own.map(({ time, spell }): Moment => ({
    time,
    from: time,
    isGood: false,
    spell,
  }));
  return {
    value: own.length / Math.max(1, average),
    done: own.length,
    average,
    moments,
    damage: damage
      .filter(({ player }) => player === guid)
      .reduce((sum, { amount }) => sum + amount, 0),
  };
}
