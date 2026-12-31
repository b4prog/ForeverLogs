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

/**
 * A flask is worth as much as two elixirs. The log can miss some of them from before the recording: see
 * `CombatantInfoEvent`. But when a player dies, it has the end of every elixir. Only then is it nearly sure that there
 * were no others.
 */
export function checkFlask(record: PlayerRecord): Result {
  const [flasks, elixirs] = [findDrinks(record, FLASKS), findDrinks(record, ELIXIRS)];
  const value = Math.min(1, flasks.length + elixirs.length / 2);
  const hasDied = record.lives.some((life) => life.hasDied);
  return { value, spells: [...flasks, ...elixirs], isUncertain: value < 1 && !hasDied };
}

/** Finds the flasks or the elixirs that the player had at the pull, or drank right after it. */
function findDrinks(
  { raid, guid, auras }: PlayerRecord,
  drinks: Drinks,
): Pick<Spell, 'id' | 'name'>[] {
  const seen = auras.filter(({ from }) => from <= MAX_DRINK_DELAY).map(({ spell }) => spell);
  const listed = raid.infos.get(guid)?.auras.map(({ spellId }) => spellId);
  return [...drinks].flatMap(([id, name]) => {
    const spell = seen.find((other) => other.id === id);
    return spell ?? (listed?.includes(id) ? { id, name } : []);
  });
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
