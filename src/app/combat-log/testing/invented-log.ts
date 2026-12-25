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

const NAMES = new Map([
  [MAGE, 'Ilvara-Dawnwhisper-Normal-EU'],
  [WARLOCK, 'Morthan-Duskweaver-Normal-EU'],
  [BOSS, 'Frost Warden'],
  [OTHER_BOSS, 'Ice Queen'],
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

export function state(
  unitFields: string,
  { owner = NO_GUID, health = 900, level = 63 } = {},
): string {
  const [guid] = unitFields.split(',');
  return [guid, owner, health, '1000,0,0,0,0,0,0,0,0,0,0,1.00,2.00,0,3.0', level].join();
}

/** The source hurts the target, which has this state afterwards. */
export function hit(source: string, target: string, targetState = {}): string {
  const amounts = '100,100,-1,16,0,0,0,nil,nil,nil,ST';
  return `SPELL_DAMAGE,${source},${target},116,"Frostbolt",16,${state(target, targetState)},${amounts}`;
}

export function aura(change: string, source: string, target: string, spellId = 10157): string {
  return `SPELL_AURA_${change},${source},${target},${spellId.toString()},"Arcane Intellect",64,BUFF`;
}

export function combatantInfo(guid: string, specializationId: number): string {
  const statistics = Array.from({ length: 22 }, () => 0).join();
  return `COMBATANT_INFO,${guid},1,${statistics},${specializationId.toString()},[],(0,0,0,0),[],[],1,0,0,0`;
}
