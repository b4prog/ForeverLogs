import type { Spell } from '../combat-log/log-event';
import type { Check, Goal } from './check';
import type { Period } from './period';

export type Rating = 'good' | 'fair' | 'poor';

/** Something that happened at a time, such as a cast. */
export interface Moment {
  /** In milliseconds after the pull. */
  time: number;
  /** When it began, as `time`. */
  from: number;
  /** Whether it went well, such as a cast at the right moment. */
  isGood: boolean;
  /** Missing if it was no spell. */
  spell?: Spell;
}

/** A part of a resource, such as rage, that a player could have had. */
export interface Loss extends Period {
  /** As the game shows it, although this is an estimate. */
  amount: number;
  /**
   * Whether a change of the stance or the form cost it. Then both times are the same. If not, the bar was full from
   * the first time to the last one, or for a moment if both are the same.
   */
  isChange: boolean;
}

/** What a check tells about a player. */
export interface Result {
  /** What the goal is about, such as the part of the time, from 0 to 1. */
  value: number;
  /** How often something was done or happened, or how much was lost. Missing if the value is a part of the time. */
  done?: number;
  /** How often it could have been done or happened, or how much there could have been. */
  possible?: number;
  /** When something was there. Missing if this is about single moments. */
  periods?: readonly Period[];
  /** The time that the periods are a part of. What happened outside of it does not count. */
  time?: readonly Period[];
  /** In the order of time. */
  moments?: readonly Moment[];
  /** What the player lost of a resource, in the order of time. They do not overlap. */
  losses?: readonly Loss[];
  /** The spells that count, such as the potions that the player drank, with their names in the log if it has any. */
  spells?: readonly Pick<Spell, 'id' | 'name'>[];
  /** The slots of the items without an enchantment: see `CombatantInfoEvent`. */
  slots?: readonly number[];
  /** As `slots`, but of the items that do not count, because an enchantment hardly helps there. */
  optionalSlots?: readonly number[];
  /** The damage that it did to the player. */
  damage?: number;
  /** What the average player of the raid has, in the unit of `done`. */
  average?: number;
}

/** A check with its result. */
export interface Finding extends Result {
  check: Check;
  /** The spell that the check is about, as the log has it. Missing if the log does not have it. */
  spell?: Spell;
  /** Missing if the site only informs about it. */
  rating?: Rating;
}

export function rate(value: number, { good, fair }: Goal): Rating {
  const isReached = (limit: number) => (good < fair ? value <= limit : value >= limit);
  if (isReached(good)) {
    return 'good';
  }
  return isReached(fair) ? 'fair' : 'poor';
}
