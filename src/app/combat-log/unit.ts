import type { LogEvent, Unit } from './log-event';

/** For the player who records. */
const RECORDS = 0x1;
/** For that player, for others in the same party, and for others in the same raid. */
const IN_RAID = RECORDS | 0x2 | 0x4;

const FRIENDLY = 0x10;
const HOSTILE = 0x40;

const CONTROLLED_BY_PLAYER = 0x100;

/** The units that the event names: its source, its target and the source of a shield. */
export function namedUnits(event: LogEvent): Unit[] {
  const units = [
    'source' in event ? event.source : undefined,
    'target' in event ? event.target : undefined,
    'shieldSource' in event ? event.shieldSource : undefined,
  ];
  return units.filter((unit) => unit !== undefined);
}

export function isPlayer(guid: string): boolean {
  return guid.startsWith('Player-');
}

/** Whether the unit is a player of the raid. This is false while an enemy controls that player. */
export function isRaidMember(unit: Unit): boolean {
  return isPlayer(unit.guid) && (unit.flags & IN_RAID) !== 0;
}

/** Whether the unit is the player who recorded the log. */
export function isRecorder(unit: Unit): boolean {
  return isPlayer(unit.guid) && (unit.flags & RECORDS) !== 0;
}

/** Such as the imp of a warlock. A totem or another guardian is a creature instead. */
export function isPet(guid: string): boolean {
  return guid.startsWith('Pet-');
}

export function isCreature(guid: string): boolean {
  return guid.startsWith('Creature-') || guid.startsWith('Vehicle-');
}

/** Tells the kind of a creature: all those with the same name have the same ID. */
export function creatureId(guid: string): string {
  return guid.split('-')[5] ?? '';
}

/**
 * Whether a player controls the unit at the time of the event.
 *
 * This is true for a player, a pet, a totem or an enemy that a player took control of. It is false for
 * a player that an enemy took control of.
 */
export function isControlledByPlayer(unit: Unit): boolean {
  return (unit.flags & CONTROLLED_BY_PLAYER) !== 0;
}

/** Such as a creature that the raid has to heal. */
export function isFriendly(unit: Unit): boolean {
  return (unit.flags & FRIENDLY) !== 0;
}

export function isHostile(unit: Unit): boolean {
  return (unit.flags & HOSTILE) !== 0;
}
