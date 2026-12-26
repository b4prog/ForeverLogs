import type { Fight } from './fight';
import { timeInFight } from './hit';
import type { WorldMarkerPlacedEvent } from './log-event';

/** A raid marker that was on the ground during a fight. */
export interface GroundMarker extends Pick<WorldMarkerPlacedEvent, 'marker' | 'x' | 'y'> {
  /** In milliseconds after the pull. */
  from: number;
  /** As `from`. It is `Infinity` if nobody moved or removed the marker. */
  to: number;
}

/** Finds the raid markers of a fight, also those that were already there at the pull. */
export function findMarkers(fight: Fight): GroundMarker[] {
  const markers: GroundMarker[] = [];
  /** The markers that are on the ground now. There is only one with each number. */
  const placed = new Map<number, GroundMarker>();
  for (const event of [...fight.markers, ...fight.events]) {
    if (event.kind !== 'worldMarkerPlaced' && event.kind !== 'worldMarkerRemoved') {
      continue;
    }
    const time = timeInFight(event, fight);
    const last = placed.get(event.marker);
    if (last) {
      last.to = time;
      placed.delete(event.marker);
    }
    if (event.kind === 'worldMarkerPlaced') {
      const { marker, x, y } = event;
      const next = { marker, x, y, from: time, to: Infinity };
      placed.set(marker, next);
      markers.push(next);
    }
  }
  return markers;
}
