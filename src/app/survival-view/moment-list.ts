import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import type { Players } from '../fight/group-hits';
import { formatExactTime, formatTime } from '../fight/time-range';
import { SpellIcon } from '../spell-icon/spell-icon';
import type { Cover } from '../survival-analysis/find-covers';
import type { Moment } from '../survival-analysis/find-moments';
import { describeMoments } from './describe-moment';
import type { ChosenDeath } from './survival-choices';
import { isInWindow, type TimeWindow } from './time-window';

/** How many rows the list has until the visitor wants more. The last seconds before a death are there as a whole. */
const ROWS = 30;
const ROWS_OF_DEATH = 300;

/** Lists all that happened to the player in the part of the fight that the timeline shows, in the order of the log. */
@Component({
  selector: 'app-moment-list',
  imports: [SpellIcon],
  template: `
    <section class="glass" aria-labelledby="moments-title">
      <div class="top">
        <h3 id="moments-title">{{ title() }}</h3>
        <label>
          <input
            type="checkbox"
            [checked]="hasUnknown()"
            (change)="hasUnknown.set(!hasUnknown())"
          />
          Show effects that are not in the catalog
        </label>
      </div>
      <p role="status">{{ rows().length === 0 ? 'The log has nothing about this time.' : '' }}</p>
      @if (rows().length > 0) {
        <div class="scroll">
          <table [attr.aria-label]="title()">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Event</th>
                <th scope="col" class="number">Change</th>
                <th scope="col" class="number">Health after it</th>
              </tr>
            </thead>
            <tbody>
              @for (row of shown(); track row.id) {
                <tr [class.death]="row.isDeath" [class.open]="row.cover && row.cover === hit()">
                  <td>
                    @if (row.cover; as cover) {
                      <button
                        type="button"
                        [attr.aria-pressed]="cover === hit()"
                        (click)="opened.emit(cover)"
                      >
                        {{ formatExactTime(row.time) }}
                      </button>
                    } @else {
                      {{ formatExactTime(row.time) }}
                    }
                  </td>
                  <td>
                    <app-spell-icon [spellId]="row.spellId" /> {{ row.title }} &ngsp;<small>{{
                      row.detail
                    }}</small>
                  </td>
                  <td class="number" [class]="row.trend">{{ row.change }}</td>
                  <td class="number">{{ row.health }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      @if (rows().length > limit()) {
        <button type="button" (click)="showMore()">
          Show more of the {{ rows().length - limit() }} others
        </button>
      }
    </section>
  `,
  styles: `
    section {
      padding: 1rem 1.25rem;
    }
    h3,
    p {
      margin: 0;
    }
    label {
      font-size: 0.875rem;
    }
    p {
      color: var(--text-muted);
    }
    .scroll {
      margin-block: 0.75rem;
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.875rem;
      font-variant-numeric: tabular-nums;
    }
    th,
    td {
      padding: 0.25rem 1rem 0.25rem 0;
      text-align: left;
      vertical-align: top;
    }
    th {
      color: var(--text-muted);
      font-weight: inherit;
      white-space: nowrap;
    }
    td:nth-child(2) {
      width: 100%;
      min-width: 14rem;
    }
    td:first-child,
    .number {
      white-space: nowrap;
    }
    .number {
      text-align: right;
    }
    tbody tr {
      border-top: 1px solid var(--border);
    }
    tbody tr:hover,
    .open {
      background: var(--hover);
    }
    .death {
      font-weight: 700;
    }
    .death td {
      border-block: 2px solid var(--loss);
    }
    .loss {
      color: var(--loss);
    }
    .gain {
      color: var(--gain);
    }
    small {
      color: var(--text-muted);
      font-size: 0.8125rem;
      font-weight: 400;
    }
    td button {
      padding: 0;
      border: none;
      background: none;
      color: var(--link);
      text-decoration: underline;
      text-underline-offset: 0.2em;
    }
    td button[aria-pressed='true'] {
      font-weight: 700;
      text-decoration-thickness: 2px;
    }
  `,
})
export class MomentList {
  readonly moments = input.required<readonly Moment[]>();
  readonly window = input.required<TimeWindow>();
  readonly players = input.required<Players>();
  /** The death whose last seconds the list shows. Missing for any other part of the fight. */
  readonly death = input<ChosenDeath>();
  /** The attack that the visitor looks at. */
  readonly hit = input<Cover>();

  readonly opened = output<Cover>();

  protected readonly formatExactTime = formatExactTime;
  protected readonly hasUnknown = signal(false);

  protected readonly title = computed(() => {
    const death = this.death();
    const { start, end } = this.window();
    return death
      ? `The last seconds before the death at ${formatTime(death.death.time / 1000)}, and what followed`
      : `Everything from ${formatTime(start / 1000)} to ${formatTime(end / 1000)}`;
  });
  protected readonly rows = computed(() => {
    const moments = this.moments().filter(
      (moment) =>
        isInWindow(this.window(), moment.time) &&
        (this.hasUnknown() || moment.kind !== 'aura' || moment.group !== 'other'),
    );
    return describeMoments(moments, this.players());
  });
  /** It starts anew with each part of the fight. */
  protected readonly limit = linkedSignal<TimeWindow, number>({
    source: this.window,
    computation: () => (this.death() ? ROWS_OF_DEATH : ROWS),
  });
  protected readonly shown = computed(() => this.rows().slice(0, this.limit()));

  protected showMore(): void {
    this.limit.update((limit) => limit + 10 * ROWS);
  }
}
