import { Component, computed, effect, inject, input, numberAttribute } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { ShareButton } from '../share/share-button';
import { countTries, formatStart, nameLog, nameRaids, UNREADABLE_LOGS } from './describe-log';
import { describeHealth, formatDuration, formatPull, nameResult, nameTry } from './describe-try';
import { LogLibrary } from './log-library';
import { LOG_SOURCE } from './log-source';
import { groupTries } from './stored-log';

/** Lists the tries of a stored log, boss by boss. */
@Component({
  selector: 'app-log-page',
  imports: [RouterLink, ShareButton],
  template: `
    @if (log(); as log) {
      @if (!isSharedFile) {
        <div class="top">
          <a class="back" routerLink="/">Back to your logs</a>
          <app-share-button [log]="log" />
        </div>
      }
      <h1>{{ nameRaids(log) }}</h1>
      <p class="lead">{{ formatStart(log) }} · {{ countTries(log) }}</p>
      <div class="encounters">
        @for (encounter of encounters(); track encounter.id) {
          <section>
            <h2 [id]="'encounter-' + encounter.id">{{ encounter.name }}</h2>
            <ol class="glass">
              @for (fight of encounter.tries; track fight.position) {
                <li>
                  <a
                    [routerLink]="['/logs', log.startTime, fight.position]"
                    [class.kill]="fight.result === 'kill'"
                    [attr.aria-describedby]="'encounter-' + encounter.id"
                    >{{ nameTry(fight) }}</a
                  >
                  <span class="pull">{{ formatPull(fight) }}</span>
                  <span class="duration">{{ formatDuration(fight) }}</span>
                  <!-- The name of a kill already tells the result. -->
                  @if (fight.result !== 'kill') {
                    <span class="result" [class]="fight.result">{{ nameResult(fight) }}</span>
                    <span class="health">
                      @for (boss of describeHealth(fight); track $index) {
                        <span>{{ boss }}</span>
                      }
                    </span>
                  }
                </li>
              }
            </ol>
          </section>
        }
      </div>
    } @else if (library.hasFailed()) {
      <h1>This log could not be opened</h1>
      <p class="lead">{{ unreadable }}</p>
    } @else if (!library.isLoading()) {
      <h1>Log not found</h1>
      <p class="lead">
        This browser does not have this log. A log only opens in the browser that imported it.
        <a routerLink="/">Go to your logs</a>
      </p>
    }
  `,
  styles: `
    h1 {
      margin-top: 1rem;
    }
    /* Two columns if each has room for its rows. The first one goes on in the second one. */
    .encounters {
      margin-top: 2.5rem;
      columns: 36rem;
      column-gap: 2rem;
    }
    /* The space is below, because a column ignores a margin at its top. */
    section {
      padding-bottom: 2.5rem;
      break-inside: avoid;
    }
    /* A single boss has the whole width. */
    section:only-child {
      column-span: all;
    }
    h2 {
      margin-block: 0 0.75rem;
    }
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
      /* The background of the first and the last row would stick out of the round corners. */
      overflow: hidden;
    }
    /* The widths make columns. On a narrow screen, the last ones go to the next line. */
    li {
      display: flex;
      position: relative;
      flex-wrap: wrap;
      gap: 0 1.25rem;
      align-items: center;
      padding: 0.625rem 1.25rem;
      font-variant-numeric: tabular-nums;
    }
    li + li {
      border-top: 1px solid var(--border);
    }
    li:hover {
      background: var(--hover);
    }
    li a {
      width: 3.25rem;
      font-weight: 700;
    }
    /* Covers the row, so that a click anywhere on it opens the try. */
    li a::after {
      position: absolute;
      inset: 0;
      content: '';
    }
    .pull {
      width: 2.75rem;
    }
    /* Has room for more than 10 minutes. It grows with the text of visitors who need more space in it. */
    .duration {
      min-width: 5.5rem;
      white-space: nowrap;
    }
    .result {
      width: 5.25rem;
    }
    .kill {
      color: var(--gain);
    }
    .wipe {
      color: var(--loss);
    }
    .health {
      color: var(--text-muted);
    }
    /* Several bosses are below each other, next to the result if this much room is left. */
    .health:has(span + span) {
      flex: 1 1 12rem;
    }
    /* The rest of a long line starts further to the right, so that it does not look like another boss. */
    .health span {
      display: block;
      padding-left: 1rem;
      text-indent: -1rem;
      text-wrap: pretty;
    }
  `,
})
export class LogPage {
  protected readonly library = inject(LogLibrary);
  protected readonly isSharedFile = inject(LOG_SOURCE).isSharedFile;
  protected readonly unreadable = UNREADABLE_LOGS;
  protected readonly nameRaids = nameRaids;
  protected readonly formatStart = formatStart;
  protected readonly countTries = countTries;
  protected readonly nameTry = nameTry;
  protected readonly nameResult = nameResult;
  protected readonly formatPull = formatPull;
  protected readonly formatDuration = formatDuration;
  protected readonly describeHealth = describeHealth;

  /** The start of the recording, which the address of the page has. */
  readonly startTime = input.required({ transform: numberAttribute });

  protected readonly log = computed(() => this.library.find(this.startTime()));
  protected readonly encounters = computed(() => groupTries(this.log()?.fights ?? []));

  constructor() {
    const title = inject(Title);
    // The title of the route stays until the log is there.
    effect(() => {
      const log = this.log();
      if (log) {
        title.setTitle(`${nameLog(log)} - ForeverLogs`);
      }
    });
  }
}
