import type { Fight } from '../combat-log/fight';
import type { Death } from '../combat-log/find-deaths';
import { assertNever } from '../shared/assert-never';
import { type Chapter, identifyBlow, type JournalLine } from './find-journal';
import type { Mechanic } from './mechanic';

/** In milliseconds. After a longer pause, the raid had recovered from the deaths before. */
const MAX_PAUSE = 15_000;

/** The part of the raid that has to be left for that. Fewer players can hold out for a while, but the try is lost. */
const MIN_LEFT = 1 / 4;

/** What cost lives in a wipe. */
export interface WipeSummary {
  /** Missing if the raid did not fall apart, such as when it gave up after a few deaths. */
  collapse?: Collapse;
  /** What cost lives before that, or in the whole try without it. What cost most of them comes first. */
  causes: readonly Cause[];
}

/**
 * The raid fell apart: at the end of the try, at least half of it died one soon after the other. The try was lost by
 * then, so what killed these players tells less about the wipe than what cost lives before.
 */
export interface Collapse {
  /** When the first of them died, in milliseconds after the pull. */
  from: number;
  /** When the last of them died. */
  to: number;
  /** How many of them there were. */
  players: number;
  /** The line of the journal that has the first of these deaths. */
  start: JournalLine;
}

/** A mechanic, or anything else that killed players. */
export interface Cause {
  /** The line of the journal that has the first life that it cost. */
  line: JournalLine;
  /** How many lives it cost. A player who comes back can lose several. */
  lives: number;
}

/** A death, and the only line of the journal that has it. */
interface Loss {
  death: Death;
  line: JournalLine;
}

/** Tells what cost lives in a wipe. Gives nothing for any other try, or if nobody died. */
export function summarizeWipe(
  { result, players }: Fight,
  journal: readonly Chapter[],
): WipeSummary | undefined {
  const losses = journal
    .flatMap(({ lines }) => lines.flatMap(listLosses))
    .sort((one, other) => one.death.time - other.death.time);
  if (result !== 'wipe' || losses.length === 0) {
    return undefined;
  }
  const latest = findLatest(losses, players.length);
  const collapse = findCollapse(latest, players.length);
  return { collapse, causes: countLives(collapse ? losses.slice(0, -latest.length) : losses) };
}

function listLosses(line: JournalLine): Loss[] {
  return listDeaths(line).map((death) => ({ death, line }));
}

function listDeaths(line: JournalLine): readonly Death[] {
  switch (line.kind) {
    case 'mechanic':
      return [...line.killed, ...line.diedWithIt];
    case 'death':
      return line.killed;
    default:
      return assertNever(line);
  }
}

/** Finds the last deaths of the try, up to the last pause in which the raid recovered. */
function findLatest(losses: readonly Loss[], raidSize: number): readonly Loss[] {
  const recoveries = losses.map(({ death }, index) => {
    const pause = death.time - (losses[index - 1]?.death.time ?? -Infinity);
    return pause > MAX_PAUSE && countLeft(losses, index, raidSize) >= MIN_LEFT * raidSize;
  });
  return losses.slice(recoveries.lastIndexOf(true));
}

/** Counts who was left before a death: the raid without those who died until then, and not again later. */
function countLeft(losses: readonly Loss[], index: number, raidSize: number): number {
  const players = losses.map(({ death }) => death.player);
  const later = new Set(players.slice(index));
  const gone = new Set(players.slice(0, index).filter((player) => !later.has(player)));
  return raidSize - gone.size;
}

/** Gives nothing if less than half of the raid died, or only a single player. */
function findCollapse(losses: readonly Loss[], raidSize: number): Collapse | undefined {
  const [first, last] = [losses[0], losses.at(-1)];
  const players = new Set(losses.map(({ death }) => death.player)).size;
  if (!first || !last || players < Math.max(2, raidSize / 2)) {
    return undefined;
  }
  return { from: first.death.time, to: last.death.time, players, start: first.line };
}

/** Counts the lives that each cause cost. If two cost the same, the one that did it first comes first. */
function countLives(losses: readonly Loss[]): Cause[] {
  const causes = new Map<Mechanic | string, Cause>();
  for (const { line } of losses) {
    const id = identifyCause(line);
    const { lives, ...cause } = causes.get(id) ?? { line, lives: 0 };
    causes.set(id, { ...cause, lives: lives + 1 });
  }
  return [...causes.values()].sort((one, other) => other.lives - one.lives);
}

/** This is the same for all deaths by a mechanic, however long after its start they came. */
function identifyCause(line: JournalLine): Mechanic | string {
  switch (line.kind) {
    case 'mechanic':
      return line.mechanic;
    case 'death':
      return line.killer?.mechanic ?? identifyBlow(line);
    default:
      return assertNever(line);
  }
}
