/**
 * Writes the lines of a log for the tests. Every name and every identifier of a player or a creature is
 * invented.
 */

export const NO_GUID = '0000000000000000';
export const NOBODY = `${NO_GUID},nil,0x80000000,0x80000000`;
export const MAGE = 'Player-5001-0A1B2C3D';
export const WARLOCK = 'Player-5001-0F0E0D0C';
export const BOSS = 'Creature-0-5001-3052-41-250001-00004D5E6F';
export const OTHER_BOSS = 'Creature-0-5001-3052-41-250002-00004D5E70';
export const IMP = 'Creature-0-5001-3052-41-250003-00004D5E71';
export const WOLF = 'Pet-0-5001-3052-41-165001-0100000001';

const NAMES = new Map([
  [MAGE, 'Ilvara-Dawnwhisper-Normal-EU'],
  [WARLOCK, 'Morthan-Duskweaver-Normal-EU'],
  [BOSS, 'Frost Warden'],
  [OTHER_BOSS, 'Ice Queen'],
  [IMP, 'Imp'],
  [WOLF, 'Greyfang'],
]);

export const START = 'ENCOUNTER_START,3999,"Frost Warden",243,10,3052';
export const KILL = 'ENCOUNTER_END,3999,"Frost Warden",243,10,1,60000';
export const WIPE = 'ENCOUNTER_END,3999,"Frost Warden",243,10,0,60000';

/** In milliseconds, for a number of seconds after 20:00. */
export function time(seconds: number): number {
  return Date.UTC(2026, 11, 24, 20) + seconds * 1000;
}

/** A line of the log, a number of seconds after 20:00. */
export function at(seconds: number, fields: string): string {
  const clock = new Date(time(seconds)).toISOString().slice(11, 23);
  return `12/24/2026 ${clock}0  ${fields}`;
}

/** The start of a recording. The game writes 18 for World of Warcraft Forever. */
export function header({ advanced = true, projectId = 18 } = {}): string {
  const isAdvanced = advanced ? '1' : '0';
  return `COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,${isAdvanced},BUILD_VERSION,1.60.1,PROJECT_ID,${projectId.toString()}`;
}

export function unit(guid: string, flags = guid.startsWith('Player-') ? '0x512' : '0xa48'): string {
  return `${guid},"${NAMES.get(guid) ?? 'Somebody'}",${flags},0x80000000`;
}

/** What the log tells about a unit, unless a test changes it. */
const STATE = {
  owner: NO_GUID,
  health: 900,
  maxHealth: 1000,
  /** What its shields can still absorb. */
  absorb: 0,
  level: 63,
  x: 1,
  y: 2,
  facing: 3,
  /** The type of the power, its amount, its maximum and the cost of the cast. */
  power: '0,0,0,0',
};

export function state(unitFields: string, changes: Partial<typeof STATE> = {}): string {
  const { owner, health, maxHealth, absorb, level, x, y, facing, power } = { ...STATE, ...changes };
  const [guid] = unitFields.split(',');
  const place = `${x.toFixed(2)},${y.toFixed(2)},0,${facing.toFixed(4)}`;
  return [guid, owner, health, maxHealth, '0,0,0,0,0', absorb, power, place, level].join();
}

export const FROSTBOLT = '116,"Frostbolt",16';
const ARCANE_INTELLECT = '1459,"Arcane Intellect",64';
const HEAL = '2054,"Heal",2';
const SHIELD = '17,"Power Word: Shield",2';

interface Damage {
  /** The fields of the spell. */
  spell?: string;
  /** The school of the damage, as the bits of `Spell.school`. */
  school?: number;
  amount?: number;
  /** The log writes -1 when there is none. */
  overkill?: number;
  resisted?: number;
  blocked?: number;
  absorbed?: number;
  critical?: boolean;
}

/** The source hurts the target with a spell. The target has this state afterwards. */
export function hit(
  source: string,
  target: string,
  targetState = {},
  { spell = FROSTBOLT, ...damage }: Damage = {},
): string {
  return `SPELL_DAMAGE,${source},${target},${spell},${state(target, targetState)},${amounts(damage)},ST`;
}

/** The source hurts the target without a spell. The source has this state afterwards. */
export function melee(
  source: string,
  target: string,
  damage: Damage = {},
  sourceState = {},
): string {
  return `SWING_DAMAGE,${source},${target},${state(source, sourceState)},${amounts(damage)}`;
}

/** The other event of the same hit, which has the state of the target afterwards. */
export function meleeLanded(
  source: string,
  target: string,
  damage: Damage = {},
  targetState = {},
): string {
  return `SWING_DAMAGE_LANDED,${source},${target},${state(target, targetState)},${amounts(damage)}`;
}

function amounts({
  school = 16,
  amount = 100,
  overkill = -1,
  resisted = 0,
  blocked = 0,
  absorbed = 0,
  critical = false,
}: Damage): string {
  const parts = [amount, amount, overkill, school, resisted, blocked, absorbed];
  return [...parts, critical ? '1' : 'nil', 'nil,nil'].join();
}

export function heal(
  source: string,
  target: string,
  { spell = HEAL, amount = 100, overhealing = 0, critical = false } = {},
  targetState = {},
): string {
  const parts = [amount, amount, overhealing, 0, critical ? '1' : 'nil'];
  return `SPELL_HEAL,${source},${target},${spell},${state(target, targetState)},${parts.join()}`;
}

/**
 * A spell gives the target some of its power, such as `10.0000,5.0000,1,100`: what it got, what it had no room for, the
 * type of the power and its maximum.
 */
export function energize(target: string, gift: string, targetState = {}): string {
  const spell = '2687,"Bloodrage",1';
  return `SPELL_ENERGIZE,${target},${target},${spell},${state(target, targetState)},${gift}`;
}

/** A spell of the source kills the target, whatever its health is. */
export function instakill(source: string, target: string): string {
  return `SPELL_INSTAKILL,${source},${target},19752,"Divine Intervention",2,0`;
}

export function death(target: string, { feigned = false } = {}): string {
  return `UNIT_DIED,${NOBODY},${target},${feigned ? '1' : '0'}`;
}

/** The source casts a spell that does nothing else. The log has the state of the source. */
export function cast(
  source: string,
  sourceState = {},
  { spell = ARCANE_INTELLECT, target = NOBODY } = {},
): string {
  return `SPELL_CAST_SUCCESS,${source},${target},${spell},${state(source, sourceState)}`;
}

/** The source starts to cast a spell. The log does not tell on whom. */
export function castStart(source: string, spell = FROSTBOLT): string {
  return `SPELL_CAST_START,${source},${NOBODY},${spell}`;
}

export function castFailed(source: string, reason: string, spell = FROSTBOLT): string {
  return `SPELL_CAST_FAILED,${source},${NOBODY},${spell},"${reason}"`;
}

/** The source stops the target, which casts a spell. */
export function interrupt(source: string, target: string, spell = FROSTBOLT): string {
  return `SPELL_INTERRUPT,${source},${target},1769,"Kick",1,${spell}`;
}

/** A shield absorbs this much of a melee hit, or of a spell if there is one. */
export function absorb(
  attacker: string,
  target: string,
  caster: string,
  amount: number,
  { spell = '', shield = SHIELD } = {},
): string {
  const attack = spell && `${spell},`;
  return `SPELL_ABSORBED,${attacker},${target},${attack}${caster},${shield},${amount.toString()},900,1`;
}

/** What the log has instead of a hit if shields absorbed all of it. */
export function absorbAll(source: string, target: string, amount: number, spell = ''): string {
  const [type, attack] = spell ? ['SPELL', `${spell},`] : ['SWING', ''];
  const amounts = [amount, amount].join();
  return `${type}_MISSED,${source},${target},${attack}ABSORB,nil,${amounts},nil`;
}

/** The change to a shield, which can now absorb this much. */
export function shield(change: string, caster: string, target: string, rest: number): string {
  return `SPELL_AURA_${change},${caster},${target},${SHIELD},BUFF,${rest.toString()}`;
}

export function aura(change: string, source: string, target: string, spellId = 10157): string {
  return `SPELL_AURA_${change},${source},${target},${spellId.toString()},"Arcane Intellect",64,BUFF`;
}

/** The change to a debuff that can stack. The log only has the number of stacks for a `DOSE`. */
export function debuff(change: string, source: string, target: string, stacks?: number): string {
  const count = stacks === undefined ? '' : `,${stacks.toString()}`;
  return `SPELL_AURA_${change},${source},${target},11597,"Sunder Armor",1,DEBUFF${count}`;
}

/** The source removes the debuff of `debuff` from the target. */
export function dispel(source: string, target: string): string {
  return `SPELL_DISPEL,${source},${target},4987,"Cleanse",2,11597,"Sunder Armor",1,DEBUFF`;
}

/** Somebody puts a raid marker on the ground. The marker is as in `WorldMarkerPlacedEvent`. */
export function placeMarker(marker: number, x: number, y: number): string {
  return `WORLD_MARKER_PLACED,3052,${[marker, x.toFixed(2), y.toFixed(2)].join()}`;
}

export function removeMarker(marker: number): string {
  return `WORLD_MARKER_REMOVED,${marker.toString()}`;
}

interface Equipment {
  /** The node of each talent, and how many points the player has in it. */
  talents?: readonly (readonly [nodeId: number, rank: number])[];
  /** By slot: the ID of the item, its level, and its enchantments if it has any. Empty for an empty slot. */
  gear?: readonly (readonly number[])[];
}

/** What the game tells about a player at the pull, with the IDs of some auras and who cast them. */
export function combatantInfo(
  guid: string,
  specializationId: number,
  auras: number[] = [],
  caster = guid,
  { talents = [], gear = [] }: Equipment = {},
): string {
  const statistics = Array.from({ length: 22 }, () => 0).join();
  const lists = [
    talents.map(([nodeId, rank]) => `(${[nodeId, 1, rank].join()})`),
    gear.map(describeItem),
    auras.map((spellId) => [caster, spellId, 1].join()),
  ].map((list) => `[${list.join()}]`);
  const [talentList = '', gearList = '', auraList = ''] = lists;
  return `COMBATANT_INFO,${guid},1,${statistics},${specializationId.toString()},${talentList},(0,0,0,0),${gearList},${auraList},1,0,0,0`;
}

function describeItem([itemId = 0, itemLevel = 0, ...enchants]: readonly number[]): string {
  const ids = enchants.length > 0 ? [...enchants, 0, 0].slice(0, 3) : [];
  return `(${[itemId, itemLevel].join()},(${ids.join()}),(),())`;
}
