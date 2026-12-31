/** A part of a fight, in whole milliseconds after the pull. */
export interface Period {
  from: number;
  to: number;
}

/**
 * Puts together the periods that overlap, and those with no longer pause between them than this one. Gives them in
 * the order of time.
 */
export function joinPeriods(periods: readonly Period[], pause = 0): Period[] {
  const joined: Period[] = [];
  for (const { from, to } of [...periods].sort((one, other) => one.from - other.from)) {
    const last = joined.at(-1);
    if (last && from - last.to <= pause) {
      last.to = Math.max(last.to, to);
    } else {
      joined.push({ from, to });
    }
  }
  return joined.filter(({ from, to }) => to > from);
}

/** Finds the time that is in both lists. In each of them, the periods come one after the other. */
export function overlapPeriods(periods: readonly Period[], others: readonly Period[]): Period[] {
  return periods.flatMap((period) =>
    others
      .map((other) => ({
        from: Math.max(period.from, other.from),
        to: Math.min(period.to, other.to),
      }))
      .filter(({ from, to }) => to > from),
  );
}

/** Finds the time of the first list that is not in the second one. The periods are as in `overlapPeriods`. */
export function removePeriods(periods: readonly Period[], others: readonly Period[]): Period[] {
  return periods.flatMap(({ from, to }) => {
    const starts = [from, ...others.map((other) => Math.max(from, other.to))];
    const ends = [...others.map((other) => Math.min(to, other.from)), to];
    return starts
      .map((start, index) => ({ from: start, to: ends[index] ?? to }))
      .filter((rest) => rest.to > rest.from);
  });
}

/** Adds up how long they take, in milliseconds. */
export function measurePeriods(periods: readonly Period[]): number {
  return periods.reduce((sum, { from, to }) => sum + to - from, 0);
}

/** Tells how much of some time a list of periods has, from 0 to 1. */
export function findPart(periods: readonly Period[], time: readonly Period[]): number {
  return measurePeriods(overlapPeriods(periods, time)) / Math.max(1, measurePeriods(time));
}

/** Gives the time around moments that come no later than this one after the other. */
export function joinMoments(times: readonly number[], pause: number): Period[] {
  // Each moment takes a millisecond, which is no part of the pause.
  return joinPeriods(
    times.map((time) => ({ from: time, to: time + 1 })),
    pause - 1,
  );
}
