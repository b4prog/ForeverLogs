import { computed, resource, Service } from '@angular/core';
import { deleteLog, listLogs } from './log-database';
import type { StoredLog } from './stored-log';

/** The logs that this browser keeps. */
@Service()
export class LogLibrary {
  private readonly stored = resource({ loader: () => listLogs() });

  /** The newest first. There is none if the site could not read them. */
  readonly logs = computed(() =>
    this.stored.hasValue() ? [...this.stored.value()].reverse() : [],
  );

  /** Whether the site does not know yet which logs there are. */
  readonly isLoading = computed(() => this.stored.status() === 'loading');

  /** Whether the browser did not let the site read the logs. */
  readonly hasFailed = computed(() => this.stored.status() === 'error');

  /** Gives the log of the recording that started at this time, if this browser has it. */
  find(startTime: number): StoredLog | undefined {
    return this.logs().find((log) => log.startTime === startTime);
  }

  /** Lists the logs again, because an import may have added one. */
  reload(): void {
    this.stored.reload();
  }

  /** Deletes a log and its fights. */
  async delete({ startTime }: StoredLog): Promise<void> {
    await deleteLog(startTime);
    this.stored.update((logs) => logs?.filter((log) => log.startTime !== startTime));
    // Changing the list stopped the reload of an import that may have ended just before.
    this.stored.reload();
  }
}
