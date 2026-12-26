import { BARROW_DEEPS } from './barrow-deeps';
import { HYJAL_SUMMIT } from './hyjal-summit';
import { ONYXIAS_LAIR } from './onyxias-lair';
import type { Room } from './room';

/** The rooms that the site has a drawing of, by the ID of the encounter. */
export const KNOWN_ROOMS: ReadonlyMap<number, Room> = new Map([
  ...BARROW_DEEPS,
  ...HYJAL_SUMMIT,
  ...ONYXIAS_LAIR,
]);
