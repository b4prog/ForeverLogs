import { countUntil } from '../shared/count-until';
import type { Spell, Unit } from './log-event';

/**
 * What a unit does with a spell:
 *
 * - `casting`: it casts the spell, which takes time.
 * - `channeling`: it goes on with a spell that only works for as long as that.
 * - `finished`: it cast the spell a short time ago. Most spells take no time, so they only have this.
 * - `unfinished`: it began to cast the spell a short time ago, and stopped. The log does not tell when.
 * - `interrupted`: somebody stopped its cast a short time ago.
 */
export type CastState = 'casting' | 'channeling' | 'finished' | 'unfinished' | 'interrupted';

/** A time in which a unit does the same with a spell. */
export interface CastPhase {
  /** In milliseconds after the pull. */
  from: number;
  /** As `from`. */
  to: number;
  state: CastState;
  /** Several if the unit cast them at nearly the same time. Each has another name. */
  spells: readonly Spell[];
  /**
   * On whom it casts them. Missing if there is no target, if they have different ones, or if the cast is
   * never finished.
   */
  target?: Unit;
  /** When the unit began or did this, as `from`. That is sooner than `from` once a channel is over. */
  since: number;
  /**
   * How long the whole cast takes, in milliseconds. Only `casting` has it. It is missing if somebody
   * interrupts the only cast of this spell, because the log does not tell how long it would have taken.
   */
  castTime?: number;
}

/** What a unit casts at a time, or what it cast a short time ago. */
export interface CastMoment extends Pick<CastPhase, 'state' | 'spells' | 'target'> {
  /** How long ago the unit began or did this, in milliseconds. */
  age: number;
  /** The part of a cast that is over, or of a channel that is left, from 0 to 1. Missing as `castTime`. */
  progress?: number;
}

/**
 * Tells what a unit casts at a time, in milliseconds after the pull. Its phases have to be in the order of
 * time, and none of them can begin before the last one ends.
 */
export function findCastMoment(phases: readonly CastPhase[], time: number): CastMoment | undefined {
  const phase = phases[countUntil(phases, time, ({ from }) => from) - 1];
  if (!phase || time >= phase.to) {
    return undefined;
  }
  const { state, spells, target, since } = phase;
  return { state, spells, target, age: time - since, progress: measureProgress(phase, time) };
}

function measureProgress(
  { from, to, state, castTime }: CastPhase,
  time: number,
): number | undefined {
  if (state === 'channeling') {
    return (to - time) / (to - from);
  }
  return castTime && Math.min(1, (time - from) / castTime);
}
