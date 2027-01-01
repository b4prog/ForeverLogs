import type { Fight } from '../combat-log/fight';
import { findHealthBefore } from '../combat-log/find-deaths';
import { readHeal } from '../combat-log/find-healing';
import type { Hit, Instant } from '../combat-log/hit';
import type { Spell, Unit } from '../combat-log/log-event';
import { isPlayer } from '../combat-log/unit';
import type { ImpactHealth } from './find-impacts';
import type { PlayerEvent } from './player-events';

/** Who did something for a player. */
export interface Provider {
  /** The player behind it. Missing if this is no player, and if the log does not tell. */
  player?: string;
  /** The unit in the log: the player, or a pet or a totem of theirs. Missing if the log does not tell. */
  unit?: Unit;
}

/** A heal on a player. What shields absorbed is in `Impact` instead. */
export interface Recovery extends Instant, Pick<Hit, 'amount' | 'critical'> {
  spell: Spell;
  provider: Provider;
  /** Whether the player healed themselves. */
  isOwn: boolean;
  /** Whether it is a tick of something that goes on. */
  isTick: boolean;
  /** What the player did not need, on top of `amount`. */
  overhealing: number;
  health: ImpactHealth;
}

/** Tells which player is behind a unit, such as a totem. */
export function findProvider({ owners }: Fight, unit?: Unit): Provider {
  const guid = unit && !isPlayer(unit.guid) ? owners.get(unit.guid) : unit?.guid;
  return { player: guid && isPlayer(guid) ? guid : undefined, unit };
}

/** Finds the heals on a player until the end of the fight, in the order of the log. */
export function findRecoveries(
  fight: Fight,
  guid: string,
  events: readonly PlayerEvent[],
): Recovery[] {
  return events.flatMap(({ event, time, index }) => {
    if (event.kind !== 'heal' || event.target.guid !== guid || event.time > fight.endTime) {
      return [];
    }
    const { spell, amount, overhealing, critical } = readHeal(event);
    const provider = findProvider(fight, event.source);
    const { state } = event;
    const { health: after, maxHealth } = state;
    const max = maxHealth >= Math.max(1, after) ? maxHealth : undefined;
    return {
      ...{ time, index, spell, amount, overhealing, critical, provider },
      isOwn: provider.player === guid,
      isTick: event.type === 'SPELL_PERIODIC_HEAL',
      health: { before: findHealthBefore(event, state), after, max },
    };
  });
}
