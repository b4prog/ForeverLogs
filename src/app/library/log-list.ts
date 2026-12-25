import { Component, computed, inject } from '@angular/core';
import { countTries, formatStart, nameRaids } from './describe-log';
import { LogLibrary } from './log-library';

@Component({
  selector: 'app-log-list',
  template: `
    @if (library.logs().length > 0) {
      <h2>Your logs</h2>
      <ul>
        @for (log of library.logs(); track log.startTime) {
          <li>
            <h3>{{ nameRaids(log) }}</h3>
            <span>{{ formatStart(log) }}</span>
            <span>{{ countTries(log) }}</span>
          </li>
        }
      </ul>
      <p>
        These logs are only in this browser, where they take {{ megabytes() }} MB. It can delete
        them if you do not visit this site for a while, so keep your files.
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
      max-width: 44rem;
    }
    ul {
      padding: 0;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
      list-style: none;
    }
    li {
      display: flex;
      flex-wrap: wrap;
      gap: 0 1.5rem;
      align-items: baseline;
      padding: 0.75rem 1.25rem;
    }
    li + li {
      border-top: 1px solid var(--border);
    }
    h3 {
      flex: 1 1 100%;
      margin: 0;
    }
    span,
    p {
      color: var(--text-muted);
    }
  `,
})
export class LogList {
  protected readonly library = inject(LogLibrary);
  protected readonly nameRaids = nameRaids;
  protected readonly formatStart = formatStart;
  protected readonly countTries = countTries;
  protected readonly megabytes = computed(() => {
    const bytes = this.library.logs().reduce((sum, log) => sum + log.storedSize, 0);
    return Math.ceil(bytes / 1_000_000);
  });
}
