import type { Fight } from './fight';
import type { Environment, LogEvent, Spell, Unit } from './log-event';
import { historyAtPull, type LogHistory } from './log-history';
import { isControlledByPlayer, isHostile, isPlayer } from './unit';

/** When something happened in a fight. */
export interface Instant {
  /** In milliseconds after the pull. */
  time: number;
  /** The place of its event in `Fight.events`. It tells what came first in the same millisecond. */
  index: number;
}

/** What a player or an enemy did or took at once, such as a blow, a tick of a poison or a heal. */
export interface Hit {
  /** In milliseconds after the pull. */
  time: number;
  /**
   * The GUID of the player who did it, or who took it if it is damage or healing taken. Missing if the log does not
   * tell whose pet it was, and for what an enemy did.
   */
  player?: string;
  /**
   * What did it for the player: a pet, a totem or an enemy that the player controls. For healing taken, it
   * did it for the source. For what an enemy did, this is a creature that the enemy controls.
   */
  pet?: Unit;
  /** Who the player did it to. Missing for damage and healing taken. */
  target?: Unit;
  /** Who did it to the player. Only for what a player took, and missing if the log does not tell. */
  source?: Unit;
  /** Missing for a melee hit and for damage from the environment. */
  spell?: Spell;
  /** Only for damage from the environment. */
  environment?: Environment;
  /** The damage or the healing, with what shields absorbed. */
  amount: number;
  /** The part of `amount` that shields absorbed. */
  absorbed: number;
  /** The part of `amount` that exceeded the health of the player. Only for damage taken. */
  overkill?: number;
  /** Damage that the target avoided, on top of `amount`. */
  blocked?: number;
  /** As `blocked`. */
  resisted?: number;
  /** Healing that the target did not need, on top of `amount`. */
  overhealing?: number;
  critical: boolean;
  /**
   * Whether this is only what a shield could still absorb when it ended. That is overhealing, but the
   * shield did not do anything then.
   */
  isLeftover?: boolean;
}

/**
 * When something happened, in milliseconds after the pull. The last hits and deaths can come just after
 * the end of the fight, and count as at the end. The log can also have an event from just before the pull
 * after it, and that one counts as at the pull.
 */
export function timeInFight({ time }: LogEvent, { startTime, endTime }: Fight): number {
  return Math.max(0, Math.min(time, endTime) - startTime);
}

/** Finds hits in the events of a fight. The history has who controls each unit at that time. */
export function findHits(
  fight: Fight,
  read: (event: LogEvent, history: LogHistory) => Hit | undefined,
): Hit[] {
  const history = historyAtPull(fight);
  return fight.events.flatMap((event) => {
    history.add(event);
    return read(event, history) ?? [];
  });
}

/** Tells who of the raid did what this unit did. Gives nothing if it is not on the side of the raid. */
export function findAuthor(
  source: Unit | undefined,
  history: LogHistory,
): Pick<Hit, 'player' | 'pet'> | undefined {
  const owner = source && history.owner(source.guid);
  if (!source || !isOfRaid(source, owner)) {
    return undefined;
  }
  return isPlayer(source.guid) ? { player: source.guid } : { player: owner, pet: source };
}

/** The poison of a player still hurts the boss while an enemy controls that player. */
function isOfRaid(source: Unit, owner?: string): boolean {
  return isPlayer(source.guid) || isControlledByPlayer(source) || isGonePet(source, owner);
}

/** An enemy also has a player as its owner after that player controlled it, but it is hostile again. */
function isGonePet(source: Unit, owner = ''): boolean {
  return isPlayer(owner) && !isHostile(source);
}
