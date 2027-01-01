import type { Spell } from '../combat-log/log-event';
import { type Consumables, ELIXIRS, FLASKS, FOODS, POTIONS } from './consumables';
import type { FightRecord } from './fight-record';
import type { Moment, Result } from './finding';
import type { PlayerRecord } from './player-record';

/**
 * The slots of the items that everybody can enchant: the head, the neck, the chest, the legs, the feet, the wrists, the
 * hands, the back, the main hand and the off hand. `CombatantInfoEvent` tells how they are numbered. There are
 * enchantments for all that fits in the off hand: a weapon, a shield or something to hold.
 */
const ENCHANTED_SLOTS = [0, 1, 4, 6, 7, 8, 9, 14, 15, 16];

/** Only for hunters. A scope only helps those who shoot, and nobody can enchant a wand or a relic. */
const RANGED_SLOT = 17;

/** The shoulders. The site names them, but does not count them: so far, their enchantments only give resistance. */
const OPTIONAL_SLOTS = [2];

/** In milliseconds. What a player gets this long after the pull is still in time. */
const MAX_DELAY = 5000;

/** Does not tell which food it was, because the log hardly ever names it. */
export function checkFood(record: PlayerRecord): Result | undefined {
  const result = checkConsumables(record, FOODS);
  return result && { value: result.value };
}

export function checkFlask(record: PlayerRecord): Result | undefined {
  return checkConsumables(record, FLASKS);
}

export function checkElixirs(record: PlayerRecord): Result | undefined {
  return checkConsumables(record, ELIXIRS);
}

/**
 * Finds which of these effects the player had at the pull, or got right after it. The log can miss some of them from
 * before the recording: see `CombatantInfoEvent`. If it does not even list what the player had at the pull, it can miss
 * any of them.
 */
function checkConsumables(
  { raid, guid, auras }: PlayerRecord,
  consumables: Consumables,
): Result | undefined {
  const seen = auras.filter(({ from }) => from <= MAX_DELAY).map(({ spell }) => spell);
  const listed = raid.infos.get(guid)?.auras.map(({ spellId }) => spellId);
  const spells = [...consumables].flatMap(([id, name]) => {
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
  const isMissing = (slot: number) => gear[slot] !== undefined && !gear[slot].enchantId;
  const worn = findEnchantedSlots(raid, guid).filter((slot) => gear[slot]);
  const slots = worn.filter(isMissing);
  const optionalSlots = OPTIONAL_SLOTS.filter(isMissing);
  const [possible, done] = [worn.length, worn.length - slots.length];
  return possible > 0
    ? { value: done / possible, done, possible, slots, optionalSlots }
    : undefined;
}

/** Finds the slots that count for a player, whether or not there is an item. */
function findEnchantedSlots(raid: FightRecord, guid: string): readonly number[] {
  const player = raid.fight.players.find((other) => other.guid === guid);
  return player?.playerClass === 'Hunter' ? [...ENCHANTED_SLOTS, RANGED_SLOT] : ENCHANTED_SLOTS;
}
