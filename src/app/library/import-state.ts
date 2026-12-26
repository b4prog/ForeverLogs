import type { StoredLog } from './stored-log';

/** Why the site could not import a file. */
export type ImportProblem =
  /** Also for the log of another World of Warcraft. */
  | 'notALog'
  /** Every fight was recorded without Advanced Combat Logging, so there is nothing to analyze. */
  | 'basicLogging'
  | 'noFights'
  /** The visitor dropped a folder, which a browser gives as a file that nothing can read. */
  | 'folder'
  /** The file changed or is gone, or the browser may not read it. */
  | 'unreadableFile'
  | 'storageFull'
  /** The browser does not let the site store anything, as in some private windows. */
  | 'storageBlocked'
  | 'unexpected';

export type ImportResult =
  | {
      kind: 'stored';
      log: StoredLog;
      /** How many fights were left out because they were recorded without Advanced Combat Logging. */
      skippedFights: number;
    }
  /** The browser already had this log, with at least as much in it. */
  | { kind: 'known'; log: StoredLog }
  | { kind: 'failed'; problem: ImportProblem };

export type ImportState =
  | { kind: 'waiting' }
  /** The progress goes from 0 to 1. */
  | { kind: 'reading'; progress: number }
  | ImportResult;

export class ImportError extends Error {
  readonly problem: ImportProblem;

  constructor(problem: ImportProblem, options?: ErrorOptions) {
    super(problem, options);
    this.problem = problem;
  }
}
