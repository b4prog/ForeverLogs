import type { Fight } from '../combat-log/fight';
import { type Instant, timeInFight } from '../combat-log/hit';
import type { LogEvent, Spell, Unit } from '../combat-log/log-event';
import type { Defense } from '../defenses/defense';
import type { DefenseIndex } from '../defenses/defenses';
import { findGroup, type InfluenceGroup } from './find-influences';
import { findProvider, type Provider, type Recovery } from './find-recoveries';

/**
 * Something that helped a player at a single moment, such as a potion. It is also there for a cast whose effect the log
 * never shows, and then only tells that somebody cast it.
 */
export interface Use extends Instant {
  spell: Spell;
  defense: Defense;
  group: InfluenceGroup;
  provider: Provider;
  /** What it healed. Missing for a cast. */
  recovery?: Recovery;
  /** Whether the log does not tell if the player was in range, such as for the totem of somebody else. */
  isReachUnknown: boolean;
}

/** A cast that could have protected somebody, and whose effect the log never shows. */
export interface DefensiveCast extends Instant {
  spell: Spell;
  defense: Defense;
  source?: Unit;
  /** The GUID of the unit that it is for, which is the caster if the log has no target. */
  target: string;
}

/** The log has no cast of it, but a death of somebody who only looks dead. So it does not name the spell either. */
export const FEIGN_DEATH: Spell = { id: 5384, name: 'Feign Death', school: 1 };

/** Finds such casts of a whole fight, in the order of the log. */
export function findDefensiveCasts(fight: Fight, index: DefenseIndex): DefensiveCast[] {
  return fight.events.flatMap((event, place) => {
    const cast = event.time > fight.endTime ? undefined : readCast(event);
    const defense = cast && index.casts.get(cast.spell.id);
    return defense && !hasOtherEvents(defense)
      ? { ...cast, defense, time: timeInFight(event, fight), index: place }
      : [];
  });
}

/** Tells what somebody cast and for whom, if the event is about a cast at all. */
function readCast(event: LogEvent): Pick<DefensiveCast, 'spell' | 'source' | 'target'> | undefined {
  if (event.kind === 'cast') {
    const { spell, source, target, state } = event;
    return { spell, source, target: target?.guid ?? state.guid };
  }
  return event.kind === 'death' && event.feigned
    ? { spell: FEIGN_DEATH, source: event.target, target: event.target.guid }
    : undefined;
}

/** Whether the log tells more about it than the cast. */
function hasOtherEvents({ auras, heals, isHidden }: Defense): boolean {
  return (auras !== undefined && !isHidden) || heals !== undefined;
}

/**
 * Finds what helped a player without an aura, in the order of the log. A heal is there once, without the cast that
 * started it, and what goes on for a while is in `Influence` instead.
 */
export function findUses(
  fight: Fight,
  guid: string,
  recoveries: readonly Recovery[],
  casts: readonly DefensiveCast[],
  index: DefenseIndex,
): Use[] {
  return [...findHeals(guid, recoveries, index), ...findCasts(fight, guid, casts)].sort(
    (one, other) => one.index - other.index,
  );
}

function findHeals(guid: string, recoveries: readonly Recovery[], index: DefenseIndex): Use[] {
  return recoveries.flatMap((recovery) => {
    const defense = index.heals.get(recovery.spell.id);
    if (!defense || recovery.isTick || recovery.amount + recovery.overhealing === 0) {
      return [];
    }
    const { time, index: place, spell, provider } = recovery;
    const group = findGroup(defense, provider, guid);
    return { time, index: place, spell, defense, group, provider, recovery, isReachUnknown: false };
  });
}

/** Finds the casts on the player, those of the player without a target, and those for everybody around the caster. */
function findCasts(fight: Fight, guid: string, casts: readonly DefensiveCast[]): Use[] {
  return casts.flatMap(({ spell, defense, source, target, time, index }) => {
    const isForPlayer = target === guid;
    if (!isForPlayer && defense.scope !== 'group') {
      return [];
    }
    const provider = findProvider(fight, source);
    const group = findGroup(defense, provider, guid);
    return { time, index, spell, defense, group, provider, isReachUnknown: !isForPlayer };
  });
}
