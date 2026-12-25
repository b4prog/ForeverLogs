import type { LogEvent, Unit } from './log-event';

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

/** Not a pet, which has a GUID of its own type. A totem or another guardian is a creature. */
export function isCreature(guid: string): boolean {
  return guid.startsWith('Creature-') || guid.startsWith('Vehicle-');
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
