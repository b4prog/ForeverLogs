import type { Fight } from '../combat-log/fight';

/** What tells a try at a boss from the others in the same log. */
export interface TryNumbers {
  /** Counts the tries at this boss, from 1. */
  number: number;
  /** Counts the kills of this boss, from 1. Missing for the only one, and for a try that is no kill. */
  killNumber?: number;
}

/** What the site shows of a fight without opening it. */
export interface FightSummary extends Omit<
  Fight,
  'players' | 'owners' | 'auras' | 'markers' | 'events'
> {
  /** Only for a try that somebody shared without the others of its log, which could not tell its numbers then. */
  numbers?: TryNumbers;
}

/** A log that this browser keeps, without what happened in its fights. */
export interface StoredLog {
  /**
   * When the recording started, as the time of an event. It tells the logs apart: two files that start
   * at the same millisecond come from the same recording.
   */
  startTime: number;
  /** In bytes. The file grows until the recording ends. */
  fileSize: number;
  fights: FightSummary[];
}

export function summarize(fight: Fight): FightSummary {
  return {
    encounterId: fight.encounterId,
    name: fight.name,
    difficultyId: fight.difficultyId,
    groupSize: fight.groupSize,
    instanceId: fight.instanceId,
    instanceName: fight.instanceName,
    startTime: fight.startTime,
    endTime: fight.endTime,
    result: fight.result,
    bosses: fight.bosses,
  };
}

/** A try at a boss. */
export interface Try extends FightSummary, TryNumbers {
  /** The position of the fight in the log. */
  position: number;
}

/** The tries at the same boss. */
export interface EncounterTries {
  id: number;
  name: string;
  tries: Try[];
}

/** Puts the tries at each boss together, in the order in which the raid first pulled the bosses. */
export function groupTries(fights: readonly FightSummary[]): EncounterTries[] {
  const names = new Map(fights.map(({ encounterId, name }) => [encounterId, name]));
  const placed = fights.map((fight, position) => ({ ...fight, position }));
  return [...names].map(([id, name]) => ({
    id,
    name,
    tries: numberTries(placed.filter(({ encounterId }) => encounterId === id)),
  }));
}

/** Gives all tries at the boss of a fight, which has this position in the log. None if there is no such fight. */
export function findTries(fights: readonly FightSummary[], position: number): Try[] {
  const boss = fights[position]?.encounterId;
  return groupTries(fights).find(({ id }) => id === boss)?.tries ?? [];
}

/** Numbers the tries at a boss, in the order of the night. */
function numberTries(fights: readonly Omit<Try, keyof TryNumbers>[]): Try[] {
  const kills = fights.filter(({ result }) => result === 'kill');
  return fights.map((fight, index) => ({
    ...fight,
    number: index + 1,
    killNumber: kills.length > 1 && kills.includes(fight) ? kills.indexOf(fight) + 1 : undefined,
    ...fight.numbers,
  }));
}
