import type { HealthSample } from './find-health';
import type { Impact } from './find-impacts';
import { findPeak, type PressureStep } from './find-pressure';
import type { PlayerSurvival } from './survival-record';

/** In milliseconds. The window for the highest damage in a short time. */
export const PEAK_WINDOW = 3000;

/** The numbers above the timeline. Each of them belongs to a moment of the fight. */
export interface SurvivalSummary {
  /** The lowest health that the log has while the player was alive. Missing if the log never tells it. */
  lowest?: HealthSample;
  /** The hit with the most damage. Missing if nothing hit the player. */
  largest?: Impact;
  /** The end of the 3 seconds with the most damage, and how much it was. */
  peak?: PressureStep;
}

/** Finds the numbers for some of the hits. The lowest health is that of all of them. */
export function summarizeSurvival(
  { samples }: PlayerSurvival,
  hits: readonly Impact[],
): SurvivalSummary {
  return {
    lowest: findLowest(samples),
    largest: findLargest(hits),
    peak: findPeak(hits, PEAK_WINDOW),
  };
}

function findLowest(samples: readonly HealthSample[]): HealthSample | undefined {
  return samples
    .filter(({ after }) => after > 0)
    .reduce<HealthSample | undefined>(
      (lowest, sample) => (lowest && lowest.after <= sample.after ? lowest : sample),
      undefined,
    );
}

function findLargest(hits: readonly Impact[]): Impact | undefined {
  return hits
    .filter(({ amount }) => amount > 0)
    .reduce<Impact | undefined>(
      (largest, hit) => (largest && largest.amount >= hit.amount ? largest : hit),
      undefined,
    );
}
