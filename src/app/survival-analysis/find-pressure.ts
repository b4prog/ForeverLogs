import type { Impact } from './find-impacts';

/** Damage at a time, such as an `Impact`. */
export type Damage = Pick<Impact, 'time' | 'amount'>;

/** The damage of the time window that ends at this time. It stays the same until the next step. */
export interface PressureStep {
  /** In milliseconds after the pull. */
  time: number;
  amount: number;
}

/**
 * Adds up the damage of each time window of this length, in milliseconds. A window has the hits at its end, but not
 * those at its start. So a hit counts from its own time on, and never before it. At the pull, a window is as long as
 * any other, although most of it is before the pull.
 */
export function findPressure(hits: readonly Damage[], length: number): PressureStep[] {
  const changes = new Map<number, number>();
  const change = (time: number, amount: number) => {
    changes.set(time, (changes.get(time) ?? 0) + amount);
  };
  for (const { time, amount } of hits) {
    change(time, amount);
    change(time + length, -amount);
  }
  const times = [...changes].sort(([one], [other]) => one - other);
  let sum = 0;
  return times.map(([time, amount]) => {
    sum += amount;
    return { time, amount: sum };
  });
}

/**
 * Finds the window with the most damage, and the first one of several. It comes from the times of the hits, and not from
 * what a chart shows. Gives nothing without any damage.
 */
export function findPeak(hits: readonly Damage[], length: number): PressureStep | undefined {
  const steps = findPressure(hits, length);
  const most = steps.reduce((highest, { amount }) => Math.max(highest, amount), 0);
  return most > 0 ? steps.find(({ amount }) => amount === most) : undefined;
}
