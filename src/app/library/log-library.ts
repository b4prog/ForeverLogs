import { computed, resource, Service } from '@angular/core';
import { listLogs } from './log-database';

/** The logs that this browser keeps. */
@Service()
export class LogLibrary {
  private readonly stored = resource({ loader: () => listLogs() });

  /** The newest first. There is none if the browser blocks storage. */
  readonly logs = computed(() =>
    this.stored.hasValue() ? [...this.stored.value()].reverse() : [],
  );

  /** Lists the logs again, because an import may have added one. */
  reload(): void {
    this.stored.reload();
  }
}
