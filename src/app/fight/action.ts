import type { Fight } from '../combat-log/fight';
import { type Cast, findCasts } from '../combat-log/find-casts';
import { findDispels } from '../combat-log/find-dispels';
import type { Spell, Unit } from '../combat-log/log-event';
import { findSlowSpells } from '../mechanics/find-slow-spells';
import { KNOWN_BOSSES } from '../mechanics/known-bosses';

/** A cast, an interrupt or a dispel. */
export interface Action {
  /**
   * When it was done, in milliseconds after the pull. If it was not, this is when somebody started the
   * cast, or when the chance to interrupt or to dispel was over.
   */
  time: number;
  /** When the cast or the aura started, as `time`. */
  from: number;
  /** If not, a cast was not finished, or nobody interrupted or dispelled something. */
  isDone: boolean;
  /** The GUID of the player who did it. Missing for an enemy, and if nobody did it. */
  player?: string;
  /** The enemy who did it. Missing for a player, and if the log does not tell. */
  source?: Unit;
  /** On whom somebody cast it, whose cast was interrupted, or who lost an aura. */
  target?: Unit;
  /** What was cast, interrupted or dispelled. */
  spell: Spell;
  /** What interrupted or dispelled it, such as Kick. */
  tool?: Spell;
}

/** Lists what the raid cast, or what its enemies did. */
export function listCasts(fight: Fight, isByEnemy: boolean): Action[] {
  return findAllCasts(fight)
    .filter((cast) => cast.isByEnemy === isByEnemy)
    .map(({ time, from, isFinished: isDone, source, target, spell }) => {
      const author = isByEnemy ? { source } : { player: source?.guid };
      return { time, from, isDone, ...author, target, spell };
    });
}

/**
 * Lists the casts that the raid interrupted, or that its enemies did. For the raid, it also has the casts
 * of the same spells that the enemies finished. The log does not tell what else the raid could have
 * interrupted.
 */
export function listInterrupts(fight: Fight, isByEnemy: boolean): Action[] {
  const casts = findAllCasts(fight).filter((cast) => cast.isByEnemy !== isByEnemy);
  const interrupted = casts.flatMap((cast) => describeInterrupt(cast, isByEnemy) ?? []);
  const spells = new Set(interrupted.map(({ spell }) => spell.id));
  const missed = casts
    .filter(({ isFinished, interrupt, spell }) => isFinished && !interrupt && spells.has(spell.id))
    .map(({ time, from, source, spell }) => ({ time, from, isDone: false, target: source, spell }));
  return [...interrupted, ...(isByEnemy ? [] : missed)].sort(
    (action, other) => action.time - other.time,
  );
}

function findAllCasts(fight: Fight): Cast[] {
  return findCasts(fight, findSlowSpells(KNOWN_BOSSES.get(fight.encounterId)));
}

function describeInterrupt(
  { from, source: target, spell, interrupt }: Cast,
  isByEnemy: boolean,
): Action | undefined {
  if (!interrupt) {
    return undefined;
  }
  const { time, source, player, spell: tool } = interrupt;
  return {
    time,
    from,
    isDone: true,
    ...(isByEnemy ? { source } : { player }),
    target,
    spell,
    tool,
  };
}

/** Lists what the raid dispelled and what it did not, or what its enemies dispelled. */
export function listDispels(fight: Fight, isByEnemy: boolean): Action[] {
  return findDispels(fight)
    .filter((dispel) => dispel.isByEnemy === isByEnemy)
    .map(({ time, from, isDone, source, player, target, aura, spell: tool }) => {
      const author = isByEnemy ? { source } : { player };
      return { time, from, isDone, ...author, target, spell: aura, tool };
    });
}
