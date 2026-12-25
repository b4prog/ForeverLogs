import type { Fight } from './fight';
import type { DamageEvent, LogEvent, MissEvent, Spell, Unit } from './log-event';
import { LogHistory } from './log-history';
import { isControlledByPlayer, isCreature, isHostile, isPlayer } from './unit';

/** What a player did to a unit at once, such as a blow or a tick of a poison. */
export interface Hit {
  /** In milliseconds after the pull. */
  time: number;
  /** The GUID of the player. Missing if the log does not tell whose pet it was. */
  player?: string;
  /** What did it for the player: a pet, a totem or an enemy that the player controls. */
  pet?: Unit;
  /** Missing for a melee hit. */
  spell?: Spell;
  target: Unit;
  amount: number;
  critical: boolean;
}

/**
 * Finds the damage that the raid did to its enemies.
 *
 * It only counts what the enemies lost, from their health or from their shields. So on a kill, the hits
 * on a boss add up to its health, unless it healed or left the fight for a while.
 */
export function findDamageDone(fight: Fight): Hit[] {
  const history = new LogHistory(fight);
  // The owners of a fight are the last ones. These auras tell who controlled an enemy at the pull.
  fight.auras.forEach((aura) => {
    history.add(aura);
  });
  return fight.events.flatMap((event) => {
    history.add(event);
    return isDamage(event) ? readHit(event, history, fight) : [];
  });
}

/** The log has a miss when a shield absorbed the whole hit. */
function isDamage(event: LogEvent): event is DamageEvent | MissEvent {
  return event.kind === 'damage' || (event.kind === 'miss' && event.missType === 'ABSORB');
}

function readHit(event: DamageEvent | MissEvent, history: LogHistory, fight: Fight): Hit[] {
  const { source, target, spell } = event;
  const owner = source && history.owner(source.guid);
  if (!source || !isOfRaid(source, owner) || !isEnemy(target)) {
    return [];
  }
  const pet = isPlayer(source.guid) ? undefined : source;
  return [
    {
      // The killing blow can come just after the end of the fight.
      time: Math.min(event.time, fight.endTime) - fight.startTime,
      player: pet ? owner : source.guid,
      pet,
      spell,
      target,
      amount: countDamage(event),
      critical: event.critical ?? false,
    },
  ];
}

/** The poison of a player still hurts the boss while an enemy controls that player. */
function isOfRaid(source: Unit, owner?: string): boolean {
  return isPlayer(source.guid) || isControlledByPlayer(source) || isGonePet(source, owner);
}

/** An enemy also has a player as its owner after that player controlled it, but it is hostile again. */
function isGonePet(source: Unit, owner = ''): boolean {
  return isPlayer(owner) && !isHostile(source);
}

/** An enemy is not always hostile: the raid can hurt a neutral one, and some bosses start as one. */
function isEnemy(target: Unit): boolean {
  return isCreature(target.guid) && !isControlledByPlayer(target);
}

function countDamage(event: DamageEvent | MissEvent): number {
  return event.kind === 'damage' ? event.amount - event.overkill + event.absorbed : event.amount;
}
