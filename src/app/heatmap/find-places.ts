import { findMoment, isDeadAt, type Track } from '../combat-log/track';
import type { Point } from '../room/room';

/** In milliseconds. Nobody runs further than 2 yards in that time, which the heatmap would not show. */
const STEP = 250;

/**
 * Finds where units were in a part of a fight, whose limits are in milliseconds after the pull. Each place
 * stands for the same time, so a unit that stays somewhere has the same place many times.
 *
 * This leaves out the time when a unit was dead, and when the log does not tell for certain where it was.
 */
export function findPlaces(
  tracks: readonly Track[],
  { start, end }: { start: number; end: number },
): Point[] {
  const times = Array.from({ length: Math.ceil((end - start) / STEP) }, (_, i) => start + i * STEP);
  return tracks.flatMap((track) => times.flatMap((time) => findPlace(track, time) ?? []));
}

function findPlace(track: Track, time: number): Point | undefined {
  const moment = isDeadAt(track, time) ? undefined : findMoment(track, time);
  return moment && !moment.isGuess ? { x: moment.x, y: moment.y } : undefined;
}
