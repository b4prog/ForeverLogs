import { InjectionToken } from '@angular/core';
import type { Fight } from '../combat-log/fight';
import { listLogs, openFight } from './log-database';
import type { StoredLog } from './stored-log';

/** Where the pages get the logs from. */
export interface LogSource {
  /**
   * Whether this is a file that somebody shared. It only has a single log, or a single try of it, and the visitor can
   * neither add anything to it nor delete it.
   */
  readonly isSharedFile: boolean;
  /** Gives the logs, the oldest first. */
  readonly listLogs: () => Promise<StoredLog[]>;
  /** Reads a fight of a log. The position is the one in `StoredLog.fights`. */
  readonly openFight: (startTime: number, position: number) => Promise<Fight>;
}

/** The logs that this browser keeps, unless the page is a shared file. */
export const LOG_SOURCE = new InjectionToken<LogSource>('LOG_SOURCE', {
  factory: () => ({ isSharedFile: false, listLogs, openFight }),
});
