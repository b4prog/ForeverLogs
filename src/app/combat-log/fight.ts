import type { AuraEvent, Encounter, LogEvent, WorldMarkerPlacedEvent } from './log-event';

export type PlayerClass =
  'Druid' | 'Hunter' | 'Mage' | 'Paladin' | 'Priest' | 'Rogue' | 'Shaman' | 'Warlock' | 'Warrior';

/** A member of the raid. */
export interface Player {
  guid: string;
  /** As in `Unit`. Missing when the log does not name the player before the end of the fight. */
  name?: string;
  /** Missing when the log does not tell it before the end of the fight, or for a class that the site does not know. */
  playerClass?: PlayerClass;
}

export interface Boss {
  guid: string;
  /** In the language of the game. */
  name: string;
  /** What was left at the end of the fight. */
  health: number;
  maxHealth: number;
}

/** A fight is unfinished when the log does not have its end. It stops with the last event of a boss. */
export type FightResult = 'kill' | 'wipe' | 'unfinished';

/**
 * A try at an encounter, from the pull to the kill or the wipe.
 *
 * The site keeps the fights of a log and drops the rest. So a fight also has everything from before the
 * pull that the analysis needs: names, classes, owners, auras and markers. It stores all of that with the
 * lines of the fight, as `pack-fight.ts` explains.
 */
export interface Fight extends Encounter {
  instanceId: number;
  /** The name of the raid, in the language of the game. Missing if the log did not name any zone. */
  instanceName?: string;
  /** As the time of an event. */
  startTime: number;
  /** As the time of an event. The last events come up to 100 ms later: see `events`. */
  endTime: number;
  result: FightResult;
  players: Player[];
  /**
   * The bosses that the raid hurt, in that order. There is none if the raid did not hurt any, as in a
   * pull by mistake.
   */
  bosses: Boss[];
  /**
   * The GUID of who controls a pet, a guardian, a totem or a trap, by the GUID of that unit. This is
   * for all the units in `events` and `auras`. The enemies have some too.
   *
   * An enemy that a player took control of also has an owner, even at the times when nobody controls
   * it. Use `isControlledByPlayer` to know whose side it is on. If several players controlled it in
   * turn, this is the last one. Give `auras` and then `events` to a `LogHistory` to follow them all.
   */
  owners: Map<string, string>;
  /**
   * The auras that the units of the fight already had at the pull. Each is the last event about the
   * aura, so reading them before `events` gives the auras at any time of the fight. A refresh also
   * has the number of stacks here, which it does not have in `events`.
   *
   * An aura from before the recording is missing when the log has had no event about it. The
   * `combatantInfo` events list some of those, but only by the ID of the spell. `findAuras` puts all of
   * this together.
   */
  auras: AuraEvent[];
  /** The raid markers that were already on the ground at the pull. */
  markers: WorldMarkerPlacedEvent[];
  /**
   * All the events from the start of the encounter to its end, and those of the next 100 ms. The log
   * often has the killing blow after the end, and it always has the death of the boss after it.
   */
  events: LogEvent[];
}
