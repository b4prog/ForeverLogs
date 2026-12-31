import { Component, computed, inject, output, signal, viewChildren } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FilterSelect } from '../shared/filter-select';
import { DeleteLog } from './delete-log';
import { countTries, formatStart, nameLog, nameRaids, UNREADABLE_LOGS } from './describe-log';
import { LogChoices } from './log-choices';
import { LogLibrary } from './log-library';
import type { StoredLog } from './stored-log';

@Component({
  selector: 'app-log-list',
  imports: [DeleteLog, FilterSelect, RouterLink],
  template: `
    @if (library.logs().length > 0) {
      <div class="bar">
        <h2>Your logs</h2>
        @if (library.logs().length > 1) {
          <div class="choices">
            @if (choices.raids().length > 1) {
              <app-filter-select
                label="Raid"
                usual="All raids"
                [options]="choices.raids()"
                [selected]="choices.raid()?.id"
                (chosen)="choices.chooseRaid($event)"
              />
            }
            @if (choices.hasSeveralBosses()) {
              <app-filter-select
                label="Boss"
                usual="All bosses"
                [options]="choices.bosses()"
                [selected]="choices.boss()?.id"
                (chosen)="choices.chooseBoss($event)"
              />
            }
            <app-filter-select
              label="Sort by"
              usual="Newest first"
              [options]="choices.orders"
              [selected]="choices.order()?.id"
              (chosen)="choices.chooseOrder($event)"
            />
          </div>
        }
      </div>
      <ul>
        @for (log of choices.logs(); track log.startTime) {
          @let dateId = 'date-' + log.startTime;
          <li class="glass">
            <h3>
              <a [routerLink]="['/logs', log.startTime]" [attr.aria-describedby]="dateId">{{
                nameRaids(log)
              }}</a>
            </h3>
            <p>
              <span [id]="dateId">{{ formatStart(log) }}</span>
              <span>{{ countTries(log) }}</span>
            </p>
            <app-delete-log [log]="log" (deleted)="leaveRow($index, log)" />
          </li>
        }
      </ul>
    } @else if (library.hasFailed()) {
      <h2>Your logs</h2>
      <p>{{ unreadable }}</p>
    }
    <p role="status" class="visually-hidden">{{ message() }}</p>
  `,
  styles: `
    :host {
      display: block;
    }
    .bar,
    .choices {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 1.5rem;
      align-items: end;
    }
    .bar {
      align-items: last baseline;
      justify-content: space-between;
      margin-bottom: 0.75rem;
    }
    .bar h2 {
      margin: 0;
    }
    /* As many columns as there is room for. A few logs share the whole width. */
    ul {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
      gap: 1rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      position: relative;
      grid-template-columns: 1fr auto;
      gap: 0 1rem;
      align-items: center;
      padding: 0.875rem 1.25rem;
    }
    li:hover {
      background: var(--thick-glass);
    }
    h3,
    li p {
      margin: 0;
    }
    /* Covers the card, so that a click anywhere on it opens the log. */
    a::after {
      position: absolute;
      inset: 0;
      content: '';
    }
    p {
      max-width: 44rem;
      color: var(--text-muted);
    }
    li p {
      display: flex;
      flex-wrap: wrap;
      gap: 0 1.5rem;
    }
    /* Stays above the link that covers the card. */
    app-delete-log {
      position: relative;
      grid-area: 1 / 2 / span 2;
      margin-right: -0.5rem;
    }
    /* A card comes a bit closer when the visitor points at it. */
    @media (prefers-reduced-motion: no-preference) {
      li {
        transition: translate 0.15s;
      }
      li:hover {
        translate: 0 -0.125rem;
      }
    }
    @media (max-width: 26rem) {
      .choices,
      app-filter-select {
        width: 100%;
      }
    }
  `,
})
export class LogList {
  private readonly deleteButtons = viewChildren(DeleteLog);
  private readonly lastDeleted = signal<StoredLog | undefined>(undefined);

  /** The visitor deleted the last log that the list showed, so none of them can get the focus. */
  readonly noneLeft = output();

  protected readonly library = inject(LogLibrary);
  protected readonly choices = inject(LogChoices);
  protected readonly unreadable = UNREADABLE_LOGS;
  protected readonly nameRaids = nameRaids;
  protected readonly formatStart = formatStart;
  protected readonly countTries = countTries;

  /**
   * What a screen reader says once a log is deleted. Others see its row disappear. The message goes
   * away when the log is back, because a screen reader does not say the same one twice.
   */
  protected readonly message = computed(() => {
    const log = this.lastDeleted();
    return log && !this.library.find(log.startTime) ? `Deleted ${nameLog(log)}` : '';
  });

  /** Moves the focus to the next log, because the button that had it disappears. */
  protected leaveRow(row: number, log: StoredLog): void {
    const buttons = this.deleteButtons();
    const target = buttons[row + 1] ?? buttons[row - 1];
    if (target) {
      target.focus();
    } else {
      this.noneLeft.emit();
    }
    this.lastDeleted.set(log);
  }
}
