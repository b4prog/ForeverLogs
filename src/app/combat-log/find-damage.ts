import type { Fight } from './fight';
import { findAuthor, findHits, type Hit, timeInFight } from './hit';
import type { DamageEvent, DamageLandedEvent, LogEvent, MissEvent, Unit } from './log-event';
import { isControlledByPlayer, isCreature, isPlayer } from './unit';

/**
 * Finds the damage that the raid did to its enemies.
 *
 * It only counts what the enemies lost, from their health or from their shields. So on a kill, the hits
 * on a boss add up to its health, unless it healed or left the fight for a while.
 */
export function findDamageDone(fight: Fight): Hit[] {
  return findHits(fight, (event, history) => {
    if (!isDamageDone(event) || !isEnemy(event.target)) {
      return undefined;
    }
    const author = findAuthor(event.source, history);
    const { overkill, ...damage } = readDamage(event);
    return (
      author && {
        ...author,
        ...damage,
        time: timeInFight(event, fight),
        target: event.target,
        amount: damage.amount - overkill,
      }
    );
  });
}

/**
 * Finds the damage that the raid took until the end of the fight.
 *
 * It counts whoever did it, because the log blames players for much of what a boss does to them. A debuff
 * that hurts everyone around a player is one example. Each hit has its full strength, even if the player
 * had less health left.
 */
export function findDamageTaken(fight: Fight): Hit[] {
  return fight.events.filter(isDamageTaken).flatMap((event) => {
    const { time, source, target } = event;
    if (!isPlayer(target.guid) || time > fight.endTime) {
      return [];
    }
    return { ...readDamage(event), time: time - fight.startTime, player: target.guid, source };
  });
}

/** The log has a miss when shields absorbed the whole hit. */
function isDamage(event: LogEvent): event is DamageEvent | DamageLandedEvent | MissEvent {
  return (
    event.kind === 'damage' ||
    event.kind === 'damageLanded' ||
    (event.kind === 'miss' && event.missType === 'ABSORB')
  );
}

/** The log has each melee hit twice. `DamageLandedEvent` explains which one to count. */
function isDamageDone(event: LogEvent): event is DamageEvent | MissEvent {
  return isDamage(event) && event.kind !== 'damageLanded';
}

export function isDamageTaken(
  event: LogEvent,
): event is DamageEvent | DamageLandedEvent | MissEvent {
  return isDamage(event) && event.type !== 'SWING_DAMAGE' && event.type !== 'SWING_MISSED';
}

/** An enemy is not always hostile: the raid can hurt a neutral one, and some bosses start as one. */
function isEnemy(target: Unit): boolean {
  return isCreature(target.guid) && !isControlledByPlayer(target);
}

export function readDamage(event: DamageEvent | DamageLandedEvent | MissEvent) {
  const { spell, critical = false } = event;
  if (event.kind === 'miss') {
    return { spell, amount: event.amount, absorbed: event.amount, overkill: 0, critical };
  }
  const { absorbed, overkill, blocked, resisted } = event;
  const environment = event.kind === 'damage' ? event.environment : undefined;
  const amount = event.amount + absorbed;
  return { spell, environment, amount, absorbed, overkill, blocked, resisted, critical };
}
