import { AMETHRAX } from './barrow-deeps/amethrax';
import { CHILLHOWL } from './barrow-deeps/chillhowl';
import { DELLYNAR_SONGWOOD } from './barrow-deeps/dellynar-songwood';
import { RAVUS_AND_DARLISSA } from './barrow-deeps/ravus-and-darlissa';
import { SONYA_DARKHALLOW } from './barrow-deeps/sonya-darkhallow';
import { UMBRINOTH } from './barrow-deeps/umbrinoth';
import { ANCIENT_OF_DECAY } from './hyjal-summit/ancient-of-decay';
import { BANDALAR } from './hyjal-summit/bandalar';
import { COUNCIL_OF_THORNS } from './hyjal-summit/council-of-thorns';
import { GHARALIS } from './hyjal-summit/gharalis';
import { KATHRIS } from './hyjal-summit/kathris';
import { NYTHUS } from './hyjal-summit/nythus';
import { OLD_GLOOMLURKER } from './hyjal-summit/old-gloomlurker';
import { PRIESTESS_OF_THE_ECLIPSE } from './hyjal-summit/priestess-of-the-eclipse';
import { RESTORATION_OF_ALARO } from './hyjal-summit/restoration-of-alaro';
import { SYLVESTRIS_AND_STORMWRAITH } from './hyjal-summit/sylvestris-and-stormwraith';
import { TIME_LOST_BATTALION } from './hyjal-summit/time-lost-battalion';
import { TRACKER_STILLWIND } from './hyjal-summit/tracker-stillwind';
import { WILD_KING } from './hyjal-summit/wild-king';
import type { KnownBoss } from './mechanic';
import { ONYXIA } from './onyxias-lair/onyxia';

/**
 * What the site knows about each boss, by the ID of the encounter. Those that are not here yet have no attack that
 * players can avoid.
 *
 * The strategies come from guides that appeared after the raids opened, and most of the IDs from logs.
 */
export const KNOWN_BOSSES: ReadonlyMap<number, KnownBoss> = new Map([
  [3491, CHILLHOWL],
  [3484, AMETHRAX],
  [3488, UMBRINOTH],
  [3487, DELLYNAR_SONGWOOD],
  [3485, RAVUS_AND_DARLISSA],
  [3490, SONYA_DARKHALLOW],
  [3337, BANDALAR],
  [3347, COUNCIL_OF_THORNS],
  [3348, NYTHUS],
  [3345, GHARALIS],
  [3346, KATHRIS],
  [3338, OLD_GLOOMLURKER],
  [3344, ANCIENT_OF_DECAY],
  [3339, TIME_LOST_BATTALION],
  [3340, SYLVESTRIS_AND_STORMWRAITH],
  [3341, PRIESTESS_OF_THE_ECLIPSE],
  [3342, RESTORATION_OF_ALARO],
  [3343, TRACKER_STILLWIND],
  [3349, WILD_KING],
  [1084, ONYXIA],
]);
