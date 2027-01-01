import { Component, computed, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import type { Player } from '../combat-log/fight';
import {
  type Death,
  type Health,
  type HealthChange,
  RECAP_LENGTH,
} from '../combat-log/find-deaths';
import { SpellIcon } from '../spell-icon/spell-icon';
import { listDetails, nameChange, nameSource, spellOf } from './describe-change';
import { formatChange, formatDecimal, formatPercentage, formatWhole } from './format-number';
import { nameGroup } from './group-hits';

/** The CSS classes for a change. There is none if shields absorbed the whole hit. */
const TRENDS = new Map([
  [-1, 'loss'],
  [1, 'gain'],
]);

/** Shows what led to a death: what changed the health of the player in the last 10 seconds. */
@Component({
  selector: 'app-death-recap',
  imports: [RouterLink, SpellIcon],
  template: `
    <table [attr.aria-label]="label()">
      <thead>
        <tr>
          <th scope="col">Before death</th>
          <th scope="col" class="ability">Ability</th>
          <th scope="col">Change</th>
          <th scope="col">Health</th>
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track $index) {
          @let health = row.health;
          <tr>
            <td>{{ row.seconds }} s</td>
            <td class="ability">
              <div>
                <span>
                  <app-spell-icon [spellId]="row.spellId" />
                  {{ row.name }}
                  @if (row.source; as source) {
                    <span class="detail">from {{ source }}</span>
                  }
                </span>
                &ngsp;<span class="detail">{{ row.details }}</span>
              </div>
              @if (health) {
                <span class="bar">
                  <span [style.width.%]="health.same"></span>
                  <span [class]="row.trend" [style.width.%]="health.changed"></span>
                </span>
              }
            </td>
            <td class="change" [class]="row.trend">{{ row.change }}</td>
            <td>
              {{ health?.after }} <span class="detail percentage">{{ health?.percentage }}</span>
            </td>
          </tr>
        }
      </tbody>
    </table>
    @if (hasUnknown()) {
      <p>
        The log has no line for an unknown loss, only the lower health after it. It can be a deadly
        fall, the cost of a spell such as Life Tap, or damage that the game does not write down.
      </p>
    }
    <p class="links">
      <a [routerLink]="[]" [queryParams]="timeline()" queryParamsHandling="merge"
        >See what protected the player</a
      >
      <a [routerLink]="[]" [queryParams]="replayLink()" queryParamsHandling="merge"
        >Watch it in the replay</a
      >
    </p>
  `,
  styles: `
    :host {
      display: block;
      padding: 0.5rem 1.25rem 1rem;
      border-top: 1px solid var(--border);
      background: var(--hover);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-variant-numeric: tabular-nums;
    }
    th,
    td {
      padding: 0.375rem 0 0.375rem 1.25rem;
      font-weight: inherit;
      text-align: right;
      vertical-align: top;
      white-space: nowrap;
    }
    th:first-child,
    td:first-child {
      padding-left: 0;
    }
    thead {
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    .ability {
      width: 100%;
      text-align: left;
      white-space: normal;
    }
    .ability div {
      display: flex;
      flex-wrap: wrap;
      gap: 0 1rem;
      align-items: baseline;
      justify-content: space-between;
    }
    app-spell-icon {
      margin-right: 0.25rem;
    }
    .detail,
    p {
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    /* As wide as 100.0%, so that the numbers before it are in line. */
    .percentage {
      display: inline-block;
      min-width: 3.25rem;
    }
    .change {
      font-weight: 600;
    }
    .loss {
      color: var(--loss);
    }
    .gain {
      color: var(--gain);
    }
    .bar {
      display: flex;
      gap: 1px;
      height: 0.25rem;
      margin-top: 0.25rem;
      border-radius: 0.125rem;
      background: var(--border);
      overflow: hidden;
      /* The high contrast mode of Windows would remove the colors, and the bar with them. */
      forced-color-adjust: none;
    }
    .bar span {
      background: var(--text-muted);
    }
    .bar .loss,
    .bar .gain {
      background: currentColor;
    }
    p {
      margin: 0.75rem 0 0;
    }
    .links {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1.5rem;
    }
    @media (max-width: 40rem) {
      :host {
        padding-inline: 0.75rem;
      }
      th,
      td {
        padding-left: 0.5rem;
      }
      /* The first title takes a line for each word. */
      th {
        overflow-wrap: normal;
        vertical-align: bottom;
        white-space: normal;
      }
      .detail {
        display: block;
      }
    }
  `,
})
export class DeathRecap {
  readonly death = input.required<Death>();
  /** By GUID. */
  readonly players = input.required<ReadonlyMap<string, Player>>();
  /** Opens the seconds around the death in the survivability view. */
  readonly timeline = input.required<Params>();

  protected readonly label = computed(() => {
    const { name } = nameGroup(this.death().killingBlow, 'player', this.players());
    return `The last 10 seconds of ${name}`;
  });
  protected readonly rows = computed(() => {
    const { recap, killingBlow } = this.death();
    return recap.map((change) => this.describe(change, killingBlow.time));
  });
  protected readonly hasUnknown = computed(() =>
    this.death().recap.some(({ kind }) => kind === 'unknown'),
  );
  /**
   * Shows this player in the replay, from the time at which the table starts. Forgets what only the list of
   * deaths and the tables have.
   */
  protected readonly replayLink = computed(() => {
    const { player, time } = this.death();
    const at = Math.max(0, time - RECAP_LENGTH) / 1000;
    return { show: 'replay', player, at, by: null, death: null };
  });

  private describe(change: HealthChange, end: number) {
    const { time, health } = change;
    const difference = measureChange(change);
    return {
      seconds: formatDecimal((end - time) / 1000),
      spellId: spellOf(change),
      name: nameChange(change, this.players()),
      source: nameSource(change, this.players()),
      details: listDetails(change).join(', '),
      change: difference === undefined ? '' : formatChange(difference),
      trend: TRENDS.get(Math.sign(difference ?? 0)),
      health: health && describeHealth(health),
    };
  }
}

/** How much health the player gained, or lost if it is below 0. Missing if the log does not tell. */
function measureChange({ kind, amount, absorbed, health }: HealthChange): number | undefined {
  if (health) {
    return health.after - health.before;
  }
  const isAbsorbed = kind === 'damage' && amount === absorbed;
  return isAbsorbed ? 0 : undefined;
}

function describeHealth({ before, after, max }: Health) {
  return {
    after: formatWhole(after),
    percentage: formatPercentage(after / max),
    /** For the bar, in percent of the maximum: what stayed the same, and then the change. */
    same: (100 * Math.min(before, after)) / max,
    changed: (100 * Math.abs(after - before)) / max,
  };
}
