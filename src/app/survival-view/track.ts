/** A part of the drawing of a row: see `draw-tracks.ts` for its path. */
export interface TrackShape {
  /** What gives the shape its look in `styles` of `TrackRow`. */
  kind:
    | 'active'
    | 'edge'
    | 'risk'
    | 'use'
    | 'pinned'
    | 'moment'
    | 'cast'
    | 'hit'
    | 'buster'
    | 'avoided'
    | 'covered'
    | 'unsure'
    | 'open'
    | 'own'
    | 'other';
  path: string;
}

/**
 * Tells what there was at a time, or nothing. What took no time also counts if it is no farther away than the reach.
 * Both are in milliseconds.
 */
export type Reader = (time: number, reach: number) => string | undefined;

/** A line of the timeline, such as an ability of an enemy or an effect on the player. */
export interface Track {
  /** Tells all rows of the timeline apart. */
  id: string;
  name: string;
  /** What else the name needs, such as the enemy that has an effect. */
  detail?: string;
  /** Gives the row its icon. Missing if there is none. */
  spellId?: number;
  shapes: readonly TrackShape[];
  /** A number at the end of the row, such as how long an effect was active. */
  figure: string;
  /** What the row shows, for those who do not see it. */
  summary: string;
  read: Reader;
}

/** Something at a single time, and the words for it. */
export interface TextAt {
  time: number;
  text: string;
}

/** Finds the thing that is the nearest to a time, if it is within reach. */
export function findNearest<Thing extends { time: number }>(
  things: readonly Thing[],
  time: number,
  reach: number,
): Thing | undefined {
  let nearest: Thing | undefined;
  for (const thing of things) {
    const distance = Math.abs(thing.time - time);
    if (distance <= reach && distance < Math.abs((nearest?.time ?? Infinity) - time)) {
      nearest = thing;
    }
  }
  return nearest;
}
