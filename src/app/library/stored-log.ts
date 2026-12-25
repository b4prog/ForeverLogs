import type { Fight } from '../combat-log/fight';

/** What the site shows of a fight without opening it. */
export type FightSummary = Omit<Fight, 'players' | 'owners' | 'auras' | 'markers' | 'events'>;

/** A log that this browser keeps, without what happened in its fights. */
export interface StoredLog {
  /**
   * When the recording started, as the time of an event. It tells the logs apart: two files that start
   * at the same millisecond come from the same recording.
   */
  startTime: number;
  fileName: string;
  /** In bytes. The file grows until the recording ends. */
  fileSize: number;
  /** What the browser keeps of the log, in bytes. */
  storedSize: number;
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
export interface Try extends FightSummary {
  /** Counts the tries at this boss, from 1. */
  number: number;
  /** The position of the fight in the log. */
  position: number;
}

/** Numbers the tries at each boss, in the order of the night. */
export function numberTries(fights: readonly FightSummary[]): Try[] {
  const counts = new Map<number, number>();
  return fights.map((fight, position) => {
    const number = (counts.get(fight.encounterId) ?? 0) + 1;
    counts.set(fight.encounterId, number);
    return { ...fight, number, position };
  });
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
  const tries = numberTries(fights);
  return [...names].map(([id, name]) => ({
    id,
    name,
    tries: tries.filter(({ encounterId }) => encounterId === id),
  }));
}
