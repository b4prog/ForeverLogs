import { findHealthBefore } from '../combat-log/find-deaths';
import type { Instant } from '../combat-log/hit';
import type { Period } from '../player-analysis/period';
import type { PlayerLife } from './find-lives';
import type { PlayerEvent } from './player-events';

/** What an event told about the health of a player. */
export interface HealthSample extends Instant {
  /** The health right before the event. */
  before: number;
  after: number;
  /** Missing if the log does not have one that fits to this health: see `UnitState`. */
  max?: number;
  /** What the shields of the player could still absorb after the event. */
  absorb: number;
}

/** A time in which the health did not change, as far as the log tells. There is none while it is unknown. */
export interface HealthStep extends Period {
  health: number;
  /** As in `HealthSample`. */
  max?: number;
  absorb: number;
  /**
   * Whether the next event shows another health, which the log does not explain. So it changed in this time. The last
   * health that the log tells is also an estimate, because nothing confirms that it stayed the same.
   */
  isEstimate: boolean;
}

/**
 * In milliseconds. The log has something new about nearly every living player in 3 seconds. After this time without
 * anything, a health that changed without an event could be anywhere.
 */
const MAX_HOLD = 5000;

/** Reads the health of a player in one life. It is empty if the log never tells it. */
export function findSamples(
  guid: string,
  life: PlayerLife,
  events: readonly PlayerEvent[],
): HealthSample[] {
  const samples: HealthSample[] = [];
  for (const { event, time, index } of events) {
    const isInLife = index >= life.from.index && index <= life.to.index;
    // More hits can follow on the one that kills, but there is no health left to take.
    const isOver = samples.at(-1)?.after === 0;
    if (isInLife && !isOver && 'state' in event && event.state.guid === guid) {
      const { health: after, maxHealth: max, absorb } = event.state;
      samples.push({
        time,
        index,
        before: findHealthBefore(event, event.state),
        after,
        max,
        absorb,
      });
    }
  }
  return samples.map((sample, index) =>
    hasWrongMaximum(sample, samples[index - 1], samples[index + 1])
      ? { ...sample, max: undefined }
      : sample,
  );
}

/** An event can already have the health that belongs to the next maximum, but still the old maximum. */
function hasWrongMaximum(
  { before, after, max = 0 }: HealthSample,
  last?: HealthSample,
  next?: HealthSample,
): boolean {
  const isNew = last !== undefined && last.after !== before;
  const isOutdated = isNew && next !== undefined && next.max !== max;
  return max <= 0 || after > max || isOutdated;
}

/** Tells how healthy the player was from one sample to the next, until the life ends. */
export function findSteps(samples: readonly HealthSample[], life: PlayerLife): HealthStep[] {
  return samples.flatMap(({ time: from, after: health, max, absorb }, index) => {
    const next = samples[index + 1];
    const isEstimate = next?.before !== health;
    const end = next?.time ?? life.to.time;
    const to = isEstimate ? Math.min(end, from + MAX_HOLD) : end;
    return to > from ? { from, to, health, max, absorb, isEstimate } : [];
  });
}

/** Health that a player lost without any line about it in the log, such as in a fall or for Life Tap. */
export interface HealthLoss extends Instant {
  /** The last health that the log told before the loss. */
  before: number;
  /** The health before the event that shows the loss. */
  after: number;
}

/**
 * Finds what a player lost without a line in the log, in the samples of one life. Another maximum changes the health
 * too, so there is none next to such a change.
 */
export function findLosses(samples: readonly HealthSample[]): HealthLoss[] {
  return samples.flatMap(({ time, index, before, max }, position) => {
    const last = samples[position - 1];
    const isLower = last !== undefined && before < last.after;
    return isLower && max !== undefined && last.max === max
      ? { time, index, before: last.after, after: before }
      : [];
  });
}

/** Tells how healthy the player was at a time, in milliseconds after the pull. Gives nothing if that is unknown. */
export function findHealthAt(steps: readonly HealthStep[], time: number): HealthStep | undefined {
  return steps.find(({ from, to }) => from <= time && time < to);
}
