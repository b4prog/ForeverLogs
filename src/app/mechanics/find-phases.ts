import type { Fight } from '../combat-log/fight';
import { type AuraSpan, findAuras } from '../combat-log/find-auras';
import { type Cast, findCasts } from '../combat-log/find-casts';
import { timeInFight } from '../combat-log/hit';
import { creatureId, isPlayer, namedUnits } from '../combat-log/unit';
import { assertNever } from '../shared/assert-never';
import { findSlowSpells } from './find-slow-spells';
import type { KnownBoss, PhaseStart } from './mechanic';

/**
 * No phase starts this close to the end of a fight, in milliseconds. An enemy that dies loses its auras, and the
 * log can have that a moment before the end.
 */
const LAST_MOMENT = 100;

/** In milliseconds. A creature that deals and takes no damage for longer than this has left the fight. */
const LONG_PAUSE = 30_000;

/** From when to when a phase went on, in milliseconds after the pull. */
export interface PhaseSpan {
  /** As in `Phase`. */
  name: string;
  from: number;
  /** When the next phase started, or the end of the fight. */
  to: number;
}

/** What the log has in a fight. */
interface Findings {
  fight: Fight;
  auras: readonly AuraSpan[];
  /** What the enemies cast, without what they did not finish. */
  casts: readonly Cast[];
}

/** Finds the phases of a fight, one right after the other. There are none if the site does not know them. */
export function findPhases(fight: Fight, boss: KnownBoss | undefined): PhaseSpan[] {
  if (!boss?.phases) {
    return [];
  }
  const duration = fight.endTime - fight.startTime;
  const casts = findCasts(fight, findSlowSpells(boss));
  const findings = {
    fight,
    auras: findAuras(fight),
    casts: casts.filter(({ isByEnemy, isFinished }) => isByEnemy && isFinished),
  };
  const starts = boss.phases
    .flatMap(({ name, start }) => findStarts(start, findings).map((from) => ({ name, from })))
    .filter(({ from }) => from < duration - LAST_MOMENT)
    .sort((one, other) => one.from - other.from)
    // Only the last one goes on if several start at once.
    .filter(({ from }, index, all) => from !== all[index + 1]?.from)
    // What starts a phase can happen again during it.
    .filter(({ name }, index, all) => name !== all[index - 1]?.name);
  return starts.map((start, index) => ({ ...start, to: starts[index + 1]?.from ?? duration }));
}

/** Finds each time that a phase can start, in milliseconds after the pull. */
function findStarts(start: PhaseStart | undefined, { fight, auras, casts }: Findings): number[] {
  if (!start) {
    return [0];
  }
  switch (start.kind) {
    case 'auraStart':
      return auras
        .filter(({ spell, isOnEnemy }) => isOnEnemy && spell.id === start.spell)
        .map(({ from }) => from);
    case 'auraEnd':
      return findLastEnds(
        auras
          .filter(({ spell }) => spell.id === start.spell)
          .filter(({ isOnEnemy, target }) =>
            start.on === 'player' ? isPlayer(target.guid) : isOnEnemy,
          ),
      );
    case 'cast':
      return casts.filter(({ spell }) => spell.id === start.spell).map(({ from }) => from);
    case 'joins':
      return findJoins(fight, start.creature);
    case 'dead':
      return findLastDeath(fight, start.creatures);
    case 'health':
      return findDrop(fight, start.creature, start.below);
    default:
      return assertNever(start);
  }
}

/** Finds when nobody has an aura any longer, because not everybody loses it at the same time. */
function findLastEnds(auras: readonly AuraSpan[]): number[] {
  const ends = auras.map(({ to }) => to);
  return ends.filter((end) => !auras.some(({ from, to }) => from <= end && end < to));
}

/** The log can have something else about a creature long before it joins the fight, such as a spell that missed. */
function findJoins(fight: Fight, creature: string): number[] {
  const times = fight.events
    .filter((event) => event.kind === 'damage' || event.kind === 'damageLanded')
    .filter((event) => namedUnits(event).some(({ guid }) => creatureId(guid) === creature))
    .map((event) => timeInFight(event, fight));
  return times.filter((time, index) => time - (times[index - 1] ?? -Infinity) > LONG_PAUSE);
}

/** Finds when the log first has the creature with less than this part of its health. */
function findDrop(fight: Fight, creature: string, below: number): number[] {
  const drop = fight.events.find(
    (event) =>
      'state' in event &&
      creatureId(event.state.guid) === creature &&
      event.state.health < below * event.state.maxHealth,
  );
  return drop ? [timeInFight(drop, fight)] : [];
}

/** Gives nothing as long as one of the creatures is alive. */
function findLastDeath(fight: Fight, creatures: readonly string[]): number[] {
  const deaths = new Map(
    fight.events
      .filter((event) => event.kind === 'death')
      .filter(({ feigned }) => !feigned)
      .map((event) => [creatureId(event.target.guid), timeInFight(event, fight)]),
  );
  const times = creatures.flatMap((creature) => deaths.get(creature) ?? []);
  return times.length === creatures.length ? [Math.max(...times)] : [];
}
