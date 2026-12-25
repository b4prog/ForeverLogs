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

/** The tries at the same boss. */
export interface EncounterTries {
  id: number;
  name: string;
  tries: FightSummary[];
}

/** Puts the tries at each boss together, in the order in which the raid first pulled the bosses. */
export function groupTries(fights: readonly FightSummary[]): EncounterTries[] {
  const names = new Map(fights.map(({ encounterId, name }) => [encounterId, name]));
  return [...names].map(([id, name]) => ({
    id,
    name,
    tries: fights.filter(({ encounterId }) => encounterId === id),
  }));
}
