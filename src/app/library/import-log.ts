import type { FoundFight } from '../combat-log/build-fight';
import { FightFinder } from '../combat-log/fight-finder';
import type { LogEvent } from '../combat-log/log-event';
import { LogReader } from '../combat-log/log-reader';
import { packFight } from '../combat-log/pack-fight';
import { readLines } from '../combat-log/read-lines';
import { ImportError, type ImportProblem, type ImportResult } from './import-state';
import { findLog, saveLog } from './log-database';
import { type FightSummary, type StoredLog, summarize } from './stored-log';

/** The number that World of Warcraft Forever writes at the start of a log. */
const FOREVER = 18;

/** How much of the file to read at once, in bytes. */
const PIECE_SIZE = 1_000_000;

/**
 * Stores the fights of a log in this browser. It stores all of them or none, even if it is stopped.
 *
 * It reports how much of the file it has read, from 0 to 1.
 */
export async function importLog(
  file: File,
  report: (progress: number) => void,
): Promise<ImportResult> {
  try {
    const startTime = await findStart(file);
    const known = await findLog(startTime, file.size);
    return known ? { kind: 'known', log: known } : await storeFights(file, startTime, report);
  } catch (error) {
    return { kind: 'failed', problem: findProblem(error) };
  }
}

/** Finds when the recording started, in the first line that can be read. */
async function findStart(file: File): Promise<number> {
  const reader = new LogReader();
  for await (const lines of readLines(file.slice(0, PIECE_SIZE))) {
    for (const line of lines) {
      const event = readEvent(reader, line);
      if (event) {
        return event.time;
      }
    }
  }
  if (file.size === 0) {
    // A file that is gone also looks empty, but the browser then refuses to read it.
    await file.arrayBuffer();
  }
  throw new ImportError('notALog');
}

/** Refuses the log of another World of Warcraft, which each start of a recording tells. */
function readEvent(reader: LogReader, line: string): LogEvent | undefined {
  const event = reader.read(line);
  if (event?.kind === 'header' && event.projectId !== FOREVER) {
    throw new ImportError('notALog');
  }
  return event;
}

async function storeFights(
  file: File,
  startTime: number,
  report: (progress: number) => void,
): Promise<ImportResult> {
  const finder = new FightFinder();
  const summaries: FightSummary[] = [];
  const fights: ArrayBuffer[] = [];
  for await (const found of findFights(file, finder, report)) {
    summaries.push(summarize(found.fight));
    fights.push(await packFight(found));
  }
  const { skippedFights } = finder;
  if (fights.length === 0) {
    throw new ImportError(skippedFights > 0 ? 'basicLogging' : 'noFights');
  }
  const log: StoredLog = {
    startTime,
    fileName: file.name,
    fileSize: file.size,
    storedSize: fights.reduce((size, fight) => size + fight.byteLength, 0),
    fights: summaries,
  };
  const known = await saveLog(log, fights);
  return known ? { kind: 'known', log: known } : { kind: 'stored', log, skippedFights };
}

async function* findFights(
  file: File,
  finder: FightFinder,
  report: (progress: number) => void,
): AsyncGenerator<FoundFight> {
  const reader = new LogReader();
  let size = 0;
  for await (const lines of readLines(file, PIECE_SIZE)) {
    for (const line of lines) {
      const found = finder.add(line, readEvent(reader, line));
      if (found) {
        yield found;
      }
    }
    size += PIECE_SIZE;
    report(Math.min(1, size / file.size));
  }
  const last = finder.finish();
  if (last) {
    yield last;
  }
}

function findProblem(error: unknown): ImportProblem {
  if (error instanceof ImportError) {
    return error.problem;
  }
  // The storage has errors of its own. Any other error of the browser is about the file.
  if (error instanceof DOMException) {
    return 'unreadableFile';
  }
  console.error(error);
  return 'unexpected';
}
