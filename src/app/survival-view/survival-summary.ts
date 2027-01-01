import { Component, computed, input, output } from '@angular/core';
import { formatPercentage, formatWhole } from '../fight/format-number';
import type { Players } from '../fight/group-hits';
import { formatTime } from '../fight/time-range';
import type { Impact } from '../survival-analysis/find-impacts';
import { PEAK_WINDOW, type SurvivalSummary } from '../survival-analysis/summarize-survival';
import { nameAbility } from './describe-survival';

/** A number above the timeline. */
interface Metric extends Result {
  id: 'deaths' | 'lowest' | 'largest' | 'peak';
  label: string;
}

interface Result {
  value: string;
  detail: string;
  /** It leads to its moment in the timeline, if it has one. */
  isButton: boolean;
}

/** Shows the most important numbers of the fight. Each of them leads to its moment in the timeline. */
@Component({
  selector: 'app-survival-summary',
  template: `
    <dl>
      @for (metric of metrics(); track metric.id) {
        <div>
          <dt>{{ metric.label }}</dt>
          <dd>
            @if (metric.isButton) {
              <button type="button" (click)="open(metric.id)">{{ metric.value }}</button>
            } @else {
              <b>{{ metric.value }}</b>
            }
            <small>{{ metric.detail }}</small>
          </dd>
        </div>
      }
    </dl>
  `,
  styles: `
    dl {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1.75rem;
      margin: 0;
    }
    dt {
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    dd {
      display: flex;
      flex-wrap: wrap;
      gap: 0 0.5rem;
      align-items: baseline;
      margin: 0;
    }
    b,
    button {
      font-size: 1.1875rem;
      font-weight: 700;
    }
    button {
      padding: 0;
      border: none;
      background: none;
      text-decoration: underline;
      text-decoration-color: var(--accent);
      text-decoration-thickness: 2px;
      text-underline-offset: 0.2em;
    }
    button:hover {
      background: none;
      text-decoration-color: currentcolor;
    }
    small {
      color: var(--text-muted);
      font-size: 0.8125rem;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class SurvivalSummaryView {
  readonly summary = input.required<SurvivalSummary>();
  /** How often the player died. */
  readonly deaths = input.required<number>();
  readonly players = input.required<Players>();
  /** What the visitor chose of the attacks, such as `Crystal Breaker`. Empty for all of them. */
  readonly scope = input('');

  /** The visitor wants to see the first death. */
  readonly deathOpened = output();
  readonly hitOpened = output<Impact>();
  /** The visitor wants to see a time, in milliseconds after the pull. */
  readonly timeOpened = output<number>();

  protected readonly metrics = computed<Metric[]>(() => {
    const { lowest, largest, peak } = this.summary();
    const scope = this.scope() ? ` of ${this.scope()}` : '';
    const ability = largest && nameAbility(largest, this.players());
    const time = `${formatWhole(PEAK_WINDOW / 1000)} seconds`;
    return [
      { id: 'deaths', label: 'Deaths in this try', ...describeDeaths(this.deaths()) },
      { id: 'lowest', label: 'Lowest health while alive', ...describeLowest(lowest) },
      { id: 'largest', label: `Largest hit${scope}`, ...describeDamage(largest, ability) },
      { id: 'peak', label: `Most damage in ${time}${scope}`, ...describeDamage(peak) },
    ];
  });

  protected open(id: Metric['id']): void {
    const { lowest, largest, peak } = this.summary();
    if (id === 'deaths') {
      this.deathOpened.emit();
    } else if (id === 'largest' && largest) {
      this.hitOpened.emit(largest);
    } else {
      const moment = id === 'lowest' ? lowest : peak;
      this.timeOpened.emit(moment?.time ?? 0);
    }
  }
}

function describeDeaths(count: number): Result {
  const isDead = count > 0;
  return { value: isDead ? formatWhole(count) : 'None', detail: '', isButton: isDead };
}

function describeLowest(lowest: SurvivalSummary['lowest']): Result {
  if (!lowest) {
    return { value: 'Unknown', detail: 'not in the log', isButton: false };
  }
  const { after, max, time } = lowest;
  const part = max === undefined ? '' : formatPercentage(after / max);
  return { value: formatWhole(after), detail: describeTime(time, part), isButton: true };
}

/** Describes the damage of a hit, or that of a short time. */
function describeDamage(damage?: { amount: number; time: number }, ability = ''): Result {
  return damage
    ? {
        value: formatWhole(damage.amount),
        detail: describeTime(damage.time, ability),
        isButton: true,
      }
    : { value: 'None', detail: '', isButton: false };
}

function describeTime(time: number, text: string): string {
  const at = `at ${formatTime(time / 1000)}`;
  return text ? `${text} ${at}` : at;
}
