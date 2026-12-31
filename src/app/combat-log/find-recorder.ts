import type { Fight } from './fight';
import { isRecorder, namedUnits } from './unit';

/** Finds the player who recorded the log, by GUID. Missing if the fight has nothing about that player. */
export function findRecorder({ events }: Pick<Fight, 'events'>): string | undefined {
  for (const event of events) {
    const recorder = namedUnits(event).find(isRecorder);
    if (recorder) {
      return recorder.guid;
    }
  }
  return undefined;
}
