import type { Spell } from '../combat-log/log-event';
import { type Drinks, ELIXIRS, FLASKS, POTIONS, WELL_FED } from './consumables';
import type { Moment, Result } from './finding';
import type { PlayerRecord } from './player-record';

/**
 * The slots of the items that nearly everybody can enchant: the head, the neck, the chest, the legs, the feet, the
 * wrists, the hands, the back and the main hand. `CombatantInfoEvent` tells how they are numbered. The log does not
 * tell whether an item for the other hand is one that nobody can enchant.
 */
const ENCHANTED_SLOTS = [0, 1, 4, 6, 7, 8, 9, 14, 15];

/** In milliseconds. Somebody who drinks this long after the pull is still in time. */
const MAX_DRINK_DELAY = 5000;

/** The log lists the food of each player at the pull. */
export function checkFood({ raid, guid }: PlayerRecord): Result | undefined {
  const info = raid.infos.get(guid);
  return info && { value: info.auras.some(({ spellId }) => spellId === WELL_FED) ? 1 : 0 };
}

export function checkFlask(record: PlayerRecord): Result | undefined {
  return checkDrinks(record, FLASKS);
}

export function checkElixirs(record: PlayerRecord): Result | undefined {
  return checkDrinks(record, ELIXIRS);
}

/**
 * Finds the flasks or the elixirs that the player had at the pull, or drank right after it. The log can miss some of
 * them from before the recording: see `CombatantInfoEvent`. If it does not even list what the player had at the pull, it
 * can miss any of them.
 */
function checkDrinks({ raid, guid, auras }: PlayerRecord, drinks: Drinks): Result | undefined {
  const seen = auras.filter(({ from }) => from <= MAX_DRINK_DELAY).map(({ spell }) => spell);
  const listed = raid.infos.get(guid)?.auras.map(({ spellId }) => spellId);
  const spells = [...drinks].flatMap(([id, name]) => {
    const spell = seen.find((other) => other.id === id);
    return spell ?? (listed?.includes(id) ? { id, name } : []);
  });
  return listed || spells.length > 0 ? { value: Math.min(1, spells.length), spells } : undefined;
}

/** A potion from before the pull counts if its effect was still there, such as one against demons. */
export function checkPotions({ casts, auras }: PlayerRecord): Result {
  const before = auras.filter(({ from }) => from === 0).map(({ spell }) => ({ time: 0, spell }));
  const moments = [...before, ...casts]
    .filter(({ spell }) => POTIONS.has(spell.id))
    .map(({ time, spell }): Moment => ({ time, from: time, isGood: true, spell }));
  return {
    value: Math.min(1, moments.length),
    done: moments.length,
    moments,
    spells: distinguish(moments.flatMap(({ spell }) => spell ?? [])),
  };
}

function distinguish(spells: readonly Spell[]): Spell[] {
  return [...new Map(spells.map((spell) => [spell.id, spell])).values()];
}

export function checkEnchants({ raid, guid }: PlayerRecord): Result | undefined {
  const gear = raid.infos.get(guid)?.gear ?? [];
  const worn = ENCHANTED_SLOTS.filter((slot) => gear[slot]);
  const slots = worn.filter((slot) => !gear[slot]?.enchantId);
  const [possible, done] = [worn.length, worn.length - slots.length];
  return possible > 0 ? { value: done / possible, done, possible, slots } : undefined;
}
