import { DRUID_SPECS } from './classes/druid';
import { HUNTER_SPECS } from './classes/hunter';
import { MAGE_SPECS } from './classes/mage';
import { PALADIN_SPECS } from './classes/paladin';
import { PRIEST_SPECS } from './classes/priest';
import { ROGUE_SPECS } from './classes/rogue';
import { SHAMAN_SPECS } from './classes/shaman';
import { WARLOCK_SPECS } from './classes/warlock';
import { WARRIOR_SPECS } from './classes/warrior';
import type { Spec } from './spec';

/** What the site knows about each specialization of WoW Forever. */
export const KNOWN_SPECS: readonly Spec[] = [
  ...DRUID_SPECS,
  ...HUNTER_SPECS,
  ...MAGE_SPECS,
  ...PALADIN_SPECS,
  ...PRIEST_SPECS,
  ...ROGUE_SPECS,
  ...SHAMAN_SPECS,
  ...WARLOCK_SPECS,
  ...WARRIOR_SPECS,
];
