import { Component, computed, input } from '@angular/core';
import type { Fight } from '../combat-log/fight';
import { formatDecimal, formatPercentage, formatWhole } from '../fight/format-number';
import { SpellIcon } from '../spell-icon/spell-icon';
import { findOutput, OutputTally } from './output';
import type { ReplayUnit } from './replay';

/** Lists the damage or the healing of a player or a boss by ability, from the pull to the time of the replay. */
@Component({
  selector: 'app-output-list',
  imports: [SpellIcon],
  template: `
    @let sums = soFar();
    <h3 id="output-title">{{ title() }}</h3>
    @if (sums.abilities.length > 0) {
      <table aria-labelledby="output-title">
        <thead>
          <tr>
            <th scope="col">Ability</th>
            <th scope="col">{{ output().kind }}</th>
            <th scope="col">Per second</th>
            <th scope="col">Share</th>
          </tr>
        </thead>
        <tbody>
          @for (ability of sums.abilities; track ability.id) {
            <tr>
              <th scope="row">
                @if (ability.spellId !== undefined) {
                  <app-spell-icon [spellId]="ability.spellId" />
                }
                {{ ability.name }}
                @if (ability.detail; as detail) {
                  <span class="detail">{{ detail }}</span>
                }
                <span class="bar" [style.width.%]="lengthOf(ability)" [style.background]="color()">
                </span>
              </th>
              <td>{{ formatWhole(ability.amount) }}</td>
              <td>{{ formatDecimal(ability.perSecond) }}</td>
              <td>{{ formatPercentage(ability.share) }}</td>
            </tr>
          }
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td>{{ formatWhole(sums.amount) }}</td>
            <td>{{ formatDecimal(sums.perSecond) }}</td>
            <td></td>
          </tr>
        </tfoot>
      </table>
    } @else {
      <p>No {{ output().kind.toLowerCase() }} so far.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 1rem;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
    }
    h3 {
      margin: 0;
      font-size: 1rem;
      line-height: inherit;
      overflow-wrap: anywhere;
    }
    p {
      margin: 0.5rem 0 0;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    table {
      width: 100%;
      margin-top: 0.5rem;
      border-collapse: collapse;
      font-size: 0.8125rem;
      font-variant-numeric: tabular-nums;
      line-height: 1.375;
    }
    th,
    td {
      padding: 0.25rem 0 0.25rem 0.625rem;
      font-weight: inherit;
      text-align: right;
      vertical-align: top;
    }
    th:first-child {
      width: 100%;
      padding-left: 0;
      overflow-wrap: anywhere;
      text-align: left;
    }
    thead th {
      color: var(--text-muted);
      vertical-align: bottom;
    }
    tbody tr {
      border-top: 1px solid var(--border);
    }
    tfoot tr {
      border-top: 2px solid var(--border);
      font-weight: 700;
    }
    app-spell-icon {
      margin-right: 0.25rem;
    }
    .detail {
      color: var(--text-muted);
    }
    .bar {
      display: block;
      height: 0.1875rem;
      margin-top: 0.125rem;
      border-radius: 0 0.1875rem 0.1875rem 0;
      /* The high contrast mode of Windows would remove the color, and the bar with it. */
      forced-color-adjust: none;
    }
  `,
})
export class OutputList {
  readonly fight = input.required<Fight>();
  /** A player or a boss. */
  readonly unit = input.required<ReplayUnit>();
  /** In milliseconds after the pull. */
  readonly time = input.required<number>();

  protected readonly formatWhole = formatWhole;
  protected readonly formatDecimal = formatDecimal;
  protected readonly formatPercentage = formatPercentage;

  /** Unlike the unit, these stay the same while the replay plays, and so does what depends on them. */
  private readonly id = computed(() => this.unit().id);
  protected readonly color = computed(() => this.unit().color);
  protected readonly output = computed(() => findOutput(this.fight(), this.id()));
  private readonly tally = computed(() => new OutputTally(this.output().hits));

  protected readonly title = computed(() => `${this.output().kind} done by ${this.unit().name}`);
  protected readonly soFar = computed(() => this.tally().until(this.time()));

  /** The length of the bar, in percent. The first ability has the longest one. */
  protected lengthOf({ amount }: { amount: number }): number {
    return (100 * amount) / (this.soFar().abilities[0]?.amount ?? amount);
  }
}
