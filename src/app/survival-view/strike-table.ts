import { Component, computed, input, output } from '@angular/core';
import { formatPercentage, formatWhole } from '../fight/format-number';
import type { Players } from '../fight/group-hits';
import { formatExactTime } from '../fight/time-range';
import type { ActiveTime } from '../survival-analysis/find-active-time';
import { type Cover, isCounted } from '../survival-analysis/find-covers';
import {
  type Strike,
  type StrikeStatus,
  summarizeStrikes,
} from '../survival-analysis/find-strikes';
import {
  describeActiveTime,
  describeChange,
  describeOutcome,
  nameEffect,
  nameProvider,
  STATUS_NAMES,
} from './describe-survival';

/** With more rows than this, the page would take long to show them. */
const MAX_ROWS = 50;

const STATUSES: readonly StrikeStatus[] = ['covered', 'partly', 'unsure', 'open', 'avoided'];

/** Lists each use of an ability against the player, with what protected the player against it. */
@Component({
  selector: 'app-strike-table',
  template: `
    <section class="glass" aria-labelledby="strikes-title">
      <h3 id="strikes-title">Every {{ name() }}</h3>
      <dl>
        @for (count of counts(); track count.name) {
          <div>
            <dt>{{ count.name }}</dt>
            <dd>{{ count.value }}</dd>
          </div>
        }
      </dl>
      <div class="scroll">
        <table [attr.aria-label]="'Every ' + name()">
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col" class="number">Damage</th>
              <th scope="col" class="number">Health</th>
              <th scope="col">Protection</th>
              <th scope="col">What protected the player</th>
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.index) {
              <tr [class.open]="row.isOpen">
                <td>
                  <button
                    type="button"
                    [attr.aria-pressed]="row.isOpen"
                    (click)="opened.emit(row.cover)"
                  >
                    {{ row.time }}
                  </button>
                </td>
                <td class="number">{{ row.damage }}</td>
                <td class="number">{{ row.health }}</td>
                <td>
                  <span [class]="row.status">{{ row.statusName }}</span>
                </td>
                <td>{{ row.protection }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (hidden() > 0) {
        <p>The {{ hidden() }} later ones are on the timeline.</p>
      }
    </section>
  `,
  styles: `
    section {
      padding: 1rem 1.25rem;
    }
    h3 {
      margin: 0 0 0.75rem;
    }
    dl {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1.75rem;
      margin: 0 0 0.75rem;
    }
    dt {
      color: var(--text-muted);
      font-size: 0.8125rem;
    }
    dd {
      margin: 0;
      font-variant-numeric: tabular-nums;
      font-weight: 600;
    }
    .scroll {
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
      padding: 0.25rem 1.25rem 0.25rem 0;
      text-align: left;
      vertical-align: top;
    }
    th {
      color: var(--text-muted);
      font-weight: inherit;
      white-space: nowrap;
    }
    td:nth-child(-n + 3) {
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
    button {
      padding: 0 0.25rem;
      border: none;
      background: none;
      color: var(--link);
      text-decoration: underline;
      text-underline-offset: 0.2em;
    }
    button[aria-pressed='true'] {
      font-weight: 700;
      text-decoration-thickness: 2px;
    }
    /* The mark has the height of the strip at each hit, so that the color does not stand alone. */
    td span::before {
      display: inline-block;
      width: 0.25rem;
      height: 0.75rem;
      margin-right: 0.5rem;
      background: currentColor;
      content: '';
      forced-color-adjust: none;
    }
    td span.covered::before {
      color: var(--gain);
    }
    td span:is(.unsure, .partly)::before {
      height: 0.5rem;
      color: var(--accent);
    }
    td span.open::before {
      height: 0.3125rem;
      color: var(--loss);
    }
    td span.avoided::before {
      height: 0.125rem;
      color: var(--text-muted);
    }
    p {
      margin: 0.75rem 0 0;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
  `,
})
export class StrikeTable {
  /** The name of the ability. */
  readonly name = input.required<string>();
  readonly strikes = input.required<readonly Strike[]>();
  readonly players = input.required<Players>();
  /** For how long the player had something against this ability. Missing if nothing hit the player. */
  readonly protectedTime = input<ActiveTime>();
  /** The attack that the visitor looks at. */
  readonly hit = input<Cover>();

  readonly opened = output<Cover>();

  protected readonly hidden = computed(() => Math.max(0, this.strikes().length - MAX_ROWS));
  protected readonly counts = computed(() => {
    const { strikes, counts, damage, coveredDamage } = summarizeStrikes(this.strikes());
    const time = this.protectedTime();
    return [
      { name: 'Times', value: formatWhole(strikes) },
      ...STATUSES.filter((status) => status !== 'partly' || counts.partly > 0).map((status) => ({
        name: STATUS_NAMES[status],
        value: formatWhole(counts[status]),
      })),
      {
        name: 'Share of its damage while covered',
        value:
          damage > 0
            ? `${formatPercentage(coveredDamage / damage)} of ${formatWhole(damage)}`
            : 'No damage',
      },
      ...(time
        ? [{ name: 'Time alive with protection against it', value: describeActiveTime(time) }]
        : []),
    ];
  });
  protected readonly rows = computed(() => {
    const index = this.hit()?.impact.index;
    return this.strikes()
      .slice(0, MAX_ROWS)
      .flatMap((strike) => {
        const [first] = strike.covers;
        const isOpen = strike.covers.some(({ impact }) => impact.index === index);
        return first ? { ...describeStrike(strike, first, this.players()), isOpen } : [];
      });
  });
}

/** A use with several hits, such as one that burns for a while, has all of them in a single row. */
function describeStrike({ covers, status }: Strike, cover: Cover, players: Players) {
  const { impact } = cover;
  const damage = covers.reduce((sum, { impact: { amount } }) => sum + amount, 0);
  const healths = covers.flatMap(({ impact: { health } }) => health ?? []);
  const [first, last] = [healths[0], healths.at(-1)];
  const hits = covers.length > 1 ? ` in ${formatWhole(covers.length)} hits` : '';
  return {
    cover,
    index: impact.index,
    time: formatExactTime(impact.time),
    damage: covers.length > 1 ? formatWhole(damage) + hits : describeOutcome(impact),
    health: describeChange(first && last && { before: first.before, after: last.after }),
    status,
    statusName: STATUS_NAMES[status],
    protection: listProtections(covers, players),
  };
}

/** Names what worked against at least one of the hits, such as `Redoubt, Holy Shield from Ilvara`. */
function listProtections(covers: readonly Cover[], players: Players): string {
  const names = new Map<string, Set<string>>();
  for (const { influence, fit } of covers.flatMap(({ active }) => active)) {
    if (isCounted(influence) && fit !== 'no') {
      const { span, defense, provider } = influence;
      const giver = nameProvider(provider, players);
      const effects = names.get(giver) ?? new Set();
      names.set(giver, effects.add(nameEffect(span.spell.name, defense)));
    }
  }
  return [...names]
    .map(([giver, effects]) => `${[...effects].join(', ')} from ${giver}`)
    .join('; ');
}
