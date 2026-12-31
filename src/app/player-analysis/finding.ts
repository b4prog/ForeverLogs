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

/** What a check tells about a player. */
export interface Result {
  /** What the goal is about, such as the part of the time, from 0 to 1. */
  value: number;
  /** How often something was done or happened. Missing if the value is a part of the time. */
  done?: number;
  /** How often it could have been done or happened. */
  possible?: number;
  /** When something was there. Missing if this is about single moments. */
  periods?: readonly Period[];
  /** The time that the periods are a part of. What happened outside of it does not count. */
  time?: readonly Period[];
  /** In the order of time. */
  moments?: readonly Moment[];
  /** The spells that count, such as the potions that the player drank, with their names in the log if it has any. */
  spells?: readonly Pick<Spell, 'id' | 'name'>[];
  /** The slots of the items without an enchantment: see `CombatantInfoEvent`. */
  slots?: readonly number[];
  /** The damage that it did to the player. */
  damage?: number;
  /** What the average player of the raid has, in the unit of `done`. */
  average?: number;
  /** Whether the log can miss something that would make it better. Then the site shows the result, but does not rate it. */
  isUncertain?: boolean;
}

/** A check with its result. */
export interface Finding extends Result {
  check: Check;
  /** The spell that the check is about, as the log has it. Missing if the log does not have it. */
  spell?: Spell;
  /** Missing if the site only informs about it, or if the log cannot tell it for sure. */
  rating?: Rating;
}

export function rate(value: number, { good, fair }: Goal): Rating {
  const isReached = (limit: number) => (good < fair ? value <= limit : value >= limit);
  if (isReached(good)) {
    return 'good';
  }
  return isReached(fair) ? 'fair' : 'poor';
}
