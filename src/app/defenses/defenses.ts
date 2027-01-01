import { CONSUMABLES } from './data/consumables';
import { DRUID } from './data/druid';
import { ENCHANTMENTS } from './data/enchantments';
import { ENEMIES } from './data/enemies';
import { HUNTER } from './data/hunter';
import { ITEMS } from './data/items';
import type { DefenseData } from './data/list-ids';
import { MAGE } from './data/mage';
import { PALADIN } from './data/paladin';
import { PRIEST } from './data/priest';
import { RACES } from './data/races';
import { ROGUE } from './data/rogue';
import { SETS } from './data/sets';
import { SHAMAN } from './data/shaman';
import { WARLOCK } from './data/warlock';
import { WARRIOR } from './data/warrior';
import type { Defense, Origin } from './defense';

const DATA: Readonly<Record<Origin, readonly DefenseData[]>> = {
  Druid: DRUID,
  Hunter: HUNTER,
  Mage: MAGE,
  Paladin: PALADIN,
  Priest: PRIEST,
  Rogue: ROGUE,
  Shaman: SHAMAN,
  Warlock: WARLOCK,
  Warrior: WARRIOR,
  race: RACES,
  consumable: CONSUMABLES,
  item: ITEMS,
  enchantment: ENCHANTMENTS,
  set: SETS,
  enemy: ENEMIES,
};

/** Everything that the site knows about what protects players, and about what puts them at risk. */
export const DEFENSES: readonly Defense[] = (
  Object.entries(DATA) as [Origin, readonly DefenseData[]][]
).flatMap(([origin, entries]) => entries.map((entry) => ({ ...entry, origin })));

/** Finds a defense by what the log has for it. A cast, its aura and its heal often share an ID, but not always. */
export interface DefenseIndex {
  auras: ReadonlyMap<number, Defense>;
  heals: ReadonlyMap<number, Defense>;
  casts: ReadonlyMap<number, Defense>;
}

/** Makes the lookup of a list, such as the whole catalog or an invented one for a test. */
export function indexDefenses(defenses: readonly Defense[]): DefenseIndex {
  const index = (field: 'auras' | 'heals' | 'casts') =>
    new Map(defenses.flatMap((defense) => (defense[field] ?? []).map((id) => [id, defense])));
  return { auras: index('auras'), heals: index('heals'), casts: index('casts') };
}

export const DEFENSE_INDEX = indexDefenses(DEFENSES);
