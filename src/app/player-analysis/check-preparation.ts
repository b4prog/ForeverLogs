import type { Spell } from '../combat-log/log-event';
import { ELIXIRS, FLASKS, POTIONS, WELL_FED } from './consumables';
import type { Moment, Result } from './finding';
import type { PlayerRecord } from './player-record';

/**
 * The slots of the items that nearly everybody can enchant: the head, the neck, the chest, the legs, the feet, the
 * wrists, the hands, the back and the main hand. `CombatantInfoEvent` tells how they are numbered. The log does not
 * tell whether an item for the other hand is one that nobody can enchant.
 */
const ENCHANTED_SLOTS = [0, 1, 4, 6, 7, 8, 9, 14, 15];

/** The log lists the food of each player at the pull. */
export function checkFood({ raid, guid }: PlayerRecord): Result | undefined {
  const info = raid.infos.get(guid);
  return info && { value: info.auras.some(({ spellId }) => spellId === WELL_FED) ? 1 : 0 };
}

/** A flask is worth as much as two elixirs. */
export function checkFlask({ auras }: PlayerRecord): Result {
  const spells = distinguish(auras.map(({ spell }) => spell));
  const flasks = spells.filter(({ id }) => FLASKS.has(id));
  const elixirs = spells.filter(({ id }) => ELIXIRS.has(id));
  return {
    value: Math.min(1, flasks.length + elixirs.length / 2),
    spells: [...flasks, ...elixirs],
  };
}

export function checkPotions({ casts }: PlayerRecord): Result {
  const moments = casts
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
