import {
  joinPeriods,
  measurePeriods,
  overlapPeriods,
  type Period,
} from '../player-analysis/period';
import { type CoverContext, findInfluenceFit, isCounted } from './find-covers';
import type { Impact } from './find-impacts';
import type { PlayerSurvival } from './survival-record';

/** For how long something was active while the player was alive, in milliseconds. */
export interface ActiveTime {
  active: number;
  alive: number;
}

/** Adds up when at least one of these periods was there while the player was alive. */
export function findActiveTime(
  periods: readonly Period[],
  { alive }: Pick<PlayerSurvival, 'alive'>,
): ActiveTime {
  return {
    active: measurePeriods(overlapPeriods(joinPeriods(periods), alive)),
    alive: measurePeriods(alive),
  };
}

/**
 * Tells for how long the player had something that counts and that works against an attack. Any hit of the attack tells
 * what it is like.
 */
export function findProtectedTime(
  survival: PlayerSurvival,
  attack: Impact,
  context: CoverContext,
): ActiveTime {
  const periods = survival.influences.filter(
    (influence) =>
      isCounted(influence) &&
      (!influence.span.isOnEnemy || influence.span.target.guid === attack.source?.guid) &&
      findInfluenceFit(influence, attack, context) === 'yes',
  );
  return findActiveTime(periods, survival);
}
