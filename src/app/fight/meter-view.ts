import { Component, computed, input } from '@angular/core';
import type { Fight } from '../combat-log/fight';
import { findDeaths } from '../combat-log/find-deaths';
import { FilterSelect } from '../shared/filter-select';
import type { Grouping } from './group-hits';
import { LinkGroup } from './link-group';
import { MAX_COMPARED, type MeterChoices } from './meter-choices';
import { namePlayer } from './name-player';
import { PlayerPicker } from './player-picker';
import { type ChartLine, TimeChart } from './time-chart';

export type GroupingNames = Readonly<Record<Grouping, { one: string; all: string }>>;

export const GROUPING_NAMES: GroupingNames = {
  player: { one: 'Player', all: 'All players' },
  ability: { one: 'Ability', all: 'All abilities' },
  target: { one: 'Target', all: 'All targets' },
  source: { one: 'Source', all: 'All sources' },
};

/**
 * What comes around a table of a fight: the filters and the chart above it, the links that change its rows,
 * and what explains it. The table itself is the content.
 */
@Component({
  selector: 'app-meter-view',
  imports: [FilterSelect, LinkGroup, PlayerPicker, TimeChart],
  host: { '(window:popstate)': 'choices().forgetRange()' },
  template: `
    @let choices = this.choices();
    @if (choices.filters().length > 0) {
      <div class="filters">
        @for (filter of choices.filters(); track filter.grouping) {
          <app-filter-select
            [label]="names()[filter.grouping].one"
            [usual]="names()[filter.grouping].all"
            [options]="filter.options"
            [selected]="filter.choice?.id"
            (chosen)="choices.choose(filter.grouping, $event)"
          />
        }
        @if (choices.comparable().length > 1 || compared().length > 0) {
          <app-player-picker
            label="Compare on the chart"
            nobody="No players"
            clearLabel="Stop comparing"
            [players]="choices.comparable()"
            [selected]="compared()"
            [max]="max"
            (chosen)="choices.compare($event)"
          />
        }
      </div>
    }
    @if (chart(); as chart) {
      <app-time-chart
        [label]="chart.label"
        [lines]="chart.lines"
        [duration]="choices.duration()"
        [deaths]="deaths()"
        [(range)]="choices.range"
      />
      <app-link-group
        [label]="amount() + ' by'"
        [options]="links()"
        [current]="choices.grouping()"
      />
    }
    <p role="status">{{ nothing() }}</p>
    <ng-content />
    @if (!nothing() && note()) {
      <p class="note">{{ note() }}</p>
    }
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 1.5rem;
      margin-bottom: 1.5rem;
    }
    app-link-group {
      margin-block: 2rem 0.75rem;
    }
    p {
      margin: 0;
    }
    .note {
      margin-top: 0.75rem;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    @media (max-width: 26rem) {
      app-filter-select,
      app-player-picker {
        width: 100%;
      }
    }
  `,
})
export class MeterView {
  readonly fight = input.required<Fight>();
  readonly choices = input.required<MeterChoices>();
  readonly names = input(GROUPING_NAMES);
  /** What the table is about, such as the damage. */
  readonly amount = input.required<string>();
  /** Missing if there is nothing to show. */
  readonly chart = input<{ label: string; lines: readonly ChartLine[] }>();
  /** Tells why there is no table, or nothing if there is one. */
  readonly nothing = input.required<string>();
  /** Explains the table if its columns alone could mislead. */
  readonly note = input<string>();

  protected readonly max = MAX_COMPARED;
  /** All of them, whatever the visitor chose. A death explains much of what the others do next. */
  protected readonly deaths = computed(() => {
    const { players } = this.fight();
    const names = new Map(players.map(({ guid, name }) => [guid, name]));
    return findDeaths(this.fight()).map(({ time, player }) => ({
      time,
      name: namePlayer(names.get(player)),
    }));
  });
  /** The GUIDs of the players that the chart compares. */
  protected readonly compared = computed(() =>
    this.choices()
      .compared()
      .map(({ guid }) => guid),
  );

  protected readonly links = computed(() =>
    this.choices()
      .filters()
      .map(({ grouping }) => ({
        id: grouping,
        name: this.names()[grouping].one,
        choices: { by: grouping },
      })),
  );
}
