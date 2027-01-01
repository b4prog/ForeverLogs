import { findPositions } from '../combat-log/find-positions';
import type { LogSource } from '../library/log-source';
import type { StoredLog } from '../library/stored-log';
import { drawFloor } from './draw-floor';
import type { Point, Room } from './room';

/**
 * Gives the room of an encounter. If the site has no drawing of it, this draws the floor from where the
 * players were in all the tries of the log. Gives nothing if the log does not tell that.
 */
export async function openRoom(
  source: LogSource,
  log: StoredLog,
  encounterId: number,
): Promise<Room | undefined> {
  // Only visitors who open a room have to load the drawings.
  const { KNOWN_ROOMS } = await import('./known-rooms');
  const known = KNOWN_ROOMS.get(encounterId);
  if (known) {
    return known;
  }
  const positions = await openPositions(source, log, encounterId);
  return positions.length > 0 ? drawFloor(positions) : undefined;
}

/** Opens one try after the other, because all of them at once could take too much memory. */
async function openPositions(
  { openFight }: LogSource,
  log: StoredLog,
  encounterId: number,
): Promise<Point[]> {
  const positions: Point[][] = [];
  for (const [position, fight] of log.fights.entries()) {
    if (fight.encounterId === encounterId) {
      positions.push(findPositions(await openFight(log.startTime, position)));
    }
  }
  return positions.flat();
}
