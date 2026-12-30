import type { Fight } from '../combat-log/fight';
import { isDamageTaken } from '../combat-log/find-damage';
import { type Hit, timeInFight } from '../combat-log/hit';
import type { DamageEvent, DamageLandedEvent, LogEvent, MissEvent } from '../combat-log/log-event';
import { isPlayer } from '../combat-log/unit';
import { findAvoidable, type TakenHit } from './find-avoidable';
import type { KnownBoss } from './mechanic';

/**
 * Something hit a player. This also counts if a shield absorbed all of it, if it missed or if the player resisted
 * it, because the player was still in its way.
 */
export interface PlayerHit extends Pick<Hit, 'time' | 'source' | 'spell' | 'environment'> {
  /** The GUID of the player. */
  player: string;
  /** Whether the player takes no such hit by standing and moving well: see `findAvoidable`. */
  isAvoidable: boolean;
  /** Whether it did nothing to the player, who dodged, resisted or was immune, for example. */
  isMissed: boolean;
}

/**
 * Whether the site tells that this hit the player. If it missed, that only counts if the player should not have been
 * in its way.
 */
export function isTold({ isAvoidable, isMissed }: PlayerHit): boolean {
  return isAvoidable || !isMissed;
}

/** Finds everything that hit a player in a fight, in the order of the log. Ends as `findDamageTaken` does. */
export function findPlayerHits(fight: Fight, boss: KnownBoss | undefined): PlayerHit[] {
  const hits = fight.events.flatMap((event) => {
    if (!isHit(event) || !isPlayer(event.target.guid) || event.time > fight.endTime) {
      return [];
    }
    const { source, target, spell } = event;
    const environment = event.kind === 'damage' ? event.environment : undefined;
    const [time, isMissed] = [timeInFight(event, fight), isMiss(event)];
    return { time, player: target.guid, source, spell, environment, isMissed };
  });
  const avoidable = findAvoidable(boss, hits);
  return hits.map((hit) => ({ ...hit, isAvoidable: avoidable.has(hit) }));
}

/**
 * Finds the damage that the players could have avoided, among what they took in a fight. There is none if the
 * site does not know the boss.
 *
 * Damage alone does not tell whom an enemy attacks, because an attack can miss. So this asks `findPlayerHits`,
 * and always agrees with what the replay shows.
 */
export function findAvoidableDamage(
  fight: Fight,
  boss: KnownBoss | undefined,
  damage: readonly Hit[],
): ReadonlySet<Hit> {
  const hits = findPlayerHits(fight, boss).filter(({ isAvoidable }) => isAvoidable);
  const avoidable = new Set(hits.map(hitKey));
  return new Set(damage.filter((hit) => avoidable.has(hitKey(hit))));
}

/** Two hits with the same key are both avoidable, or none of them is. */
function hitKey({ time, player, source, spell, environment }: TakenHit): string {
  return [time, player, source?.guid, spell?.id, environment].join(' ');
}

/** The log has what shields absorbed twice for a melee hit, and `isDamageTaken` tells which one counts. */
function isHit(event: LogEvent): event is DamageEvent | DamageLandedEvent | MissEvent {
  return isMiss(event) || isDamageTaken(event);
}

/** The log also has a miss if shields absorbed the whole hit, but that one hit the player. */
function isMiss(event: LogEvent): event is MissEvent {
  return event.kind === 'miss' && event.missType !== 'ABSORB';
}
