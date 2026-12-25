import { Component, computed, effect, inject, input, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  type NavigationExtras,
  type Params,
  Router,
  RouterLink,
} from '@angular/router';
import type { Fight } from '../combat-log/fight';
import type { Analysis } from './analysis';
import { countPerSecond } from './chart-scale';
import { type FilterOption, FilterSelect } from './filter-select';
import { formatDecimal, formatPercentage, formatWhole } from './format-number';
import { addGroups, groupHits, type Grouping, type HitGroup, nameGroup } from './group-hits';
import { type MeterColumn, type MeterRow, MeterTable } from './meter-table';
import { namePlayer } from './name-player';
import { TimeChart } from './time-chart';
import {
  countSeconds,
  isInRange,
  isSameRange,
  isWholeFight,
  measureFight,
  readRange,
  writeRange,
} from './time-range';

const NAMES: Readonly<Record<Grouping, { one: string; all: string }>> = {
  player: { one: 'Player', all: 'All players' },
  ability: { one: 'Ability', all: 'All abilities' },
  target: { one: 'Target', all: 'All targets' },
  source: { one: 'Source', all: 'All sources' },
};

/** In milliseconds. Browsers refuse to change the address of a page too often. */
const SAVE_DELAY = 300;

/**
 * Shows an analysis of a fight, such as who hurt which enemies and with what.
 *
 * What the visitor chooses is in the address of the page. So it stays after a refresh, and the back
 * button goes back to the choice before.
 */
@Component({
  selector: 'app-fight-meter',
  imports: [FilterSelect, MeterTable, RouterLink, TimeChart],
  host: { '(window:popstate)': 'forgetRange()' },
  template: `
    @let analysis = this.analysis();
    <h2 class="visually-hidden">{{ analysis.name }}</h2>
    @if (allHits().length > 0) {
      <div class="filters">
        @for (filter of filters(); track filter.grouping) {
          <app-filter-select
            [label]="names[filter.grouping].one"
            [all]="names[filter.grouping].all"
            [options]="filter.options"
            [selected]="filter.choice?.id"
            (chosen)="open(choose(filter.grouping, $event))"
          />
        }
      </div>
    }
    @if (hits().length > 0) {
      <app-time-chart
        [label]="analysis.amount + ' per second'"
        [values]="perSecond()"
        [duration]="duration()"
        [(range)]="range"
      />
      <div class="groupings" role="group" aria-labelledby="amount-by">
        <span id="amount-by">{{ analysis.amount }} by</span>
        @for (option of analysis.groupings; track option) {
          <a
            [routerLink]="[]"
            [queryParams]="{ by: option }"
            queryParamsHandling="merge"
            scroll="manual"
            [attr.aria-current]="option === grouping() || null"
            >{{ names[option].one }}</a
          >
        }
      </div>
    }
    <p role="status">{{ nothing() }}</p>
    @if (rows().length > 0) {
      <app-meter-table
        [label]="tableLabel()"
        [nameLabel]="names[grouping()].one"
        [columns]="columns()"
        [rows]="rows()"
        [total]="total()"
      />
      @if (analysis.note; as note) {
        <p class="note">{{ note }}</p>
      }
    }
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 1.5rem;
      margin-bottom: 1.5rem;
    }
    .groupings {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
      align-items: center;
      margin-block: 2rem 0.75rem;
    }
    .groupings span {
      margin-right: 0.5rem;
      font-weight: 700;
    }
    .groupings a {
      padding: 0.25rem 0.75rem;
      border-radius: 0.375rem;
      color: var(--text);
      text-decoration: none;
    }
    .groupings a:hover {
      background: var(--border);
    }
    .groupings a[aria-current] {
      background: var(--text);
      color: var(--page);
    }
    /* This high contrast mode removes the background that marks the choice. */
    @media (forced-colors: active) {
      .groupings a[aria-current] {
        border: 2px solid;
      }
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
      .groupings span {
        width: 100%;
      }
    }
  `,
})
export class FightMeter {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly address = toSignal(this.route.queryParamMap, { requireSync: true });

  readonly fight = input.required<Fight>();
  readonly analysis = input.required<Analysis>();

  protected readonly names = NAMES;
  protected readonly duration = computed(() => measureFight(this.fight()));

  /** By GUID. */
  private readonly players = computed(
    () => new Map(this.fight().players.map((player) => [player.guid, player])),
  );
  protected readonly allHits = computed(() => this.analysis().find(this.fight()));

  /** What the visitor can choose one of. */
  private readonly options = computed(() =>
    this.analysis().groupings.map((grouping) => ({
      grouping,
      options: grouping === 'player' ? this.listPlayers() : this.listGroups(grouping),
    })),
  );

  /** The same, with what the visitor chose. */
  protected readonly filters = computed(() =>
    this.options().map(({ grouping, options }) => {
      const choice = this.address().get(grouping);
      return { grouping, options, choice: options.find(({ id }) => id === choice) };
    }),
  );

  protected readonly grouping = computed(() => {
    const by = this.address().get('by');
    return this.analysis().groupings.find((grouping) => grouping === by) ?? 'player';
  });

  /** What tells more about a single row: something else that the visitor did not choose one of yet. */
  private readonly nextGrouping = computed(
    () =>
      this.filters().find(({ grouping, choice }) => grouping !== this.grouping() && !choice)
        ?.grouping,
  );

  private readonly savedRange = computed(
    () => readRange(this.address().get('from'), this.address().get('to'), this.duration()),
    { equal: isSameRange },
  );
  protected readonly range = linkedSignal(() => this.savedRange());

  /** What the visitor chose of the whole fight. The chart shows it. */
  protected readonly hits = computed(() => {
    const players = this.players();
    const chosen = this.filters().filter(({ choice }) => choice);
    return this.allHits().filter((hit) =>
      chosen.every(({ grouping, choice }) => nameGroup(hit, grouping, players).id === choice?.id),
    );
  });
  protected readonly perSecond = computed(() => countPerSecond(this.hits(), this.duration()));

  /** What the visitor chose of a part of the fight. The table shows it. */
  private readonly groups = computed(() => {
    const hits = this.hits().filter(({ time }) => isInRange(time, this.range(), this.duration()));
    return groupHits(hits, this.grouping(), this.players());
  });
  protected readonly total = computed(() => addGroups('Total', this.groups()));

  protected readonly columns = computed<MeterColumn<HitGroup>[]>(() => {
    const { amount: label, columns } = this.analysis();
    const total = this.total().amount || 1;
    const seconds = countSeconds(this.range(), this.duration());
    return [
      { label, value: ({ amount }) => amount, format: formatWhole },
      { label: 'Share', value: ({ amount }) => amount / total, format: formatPercentage },
      { label: 'Per second', value: ({ amount }) => amount / seconds, format: formatDecimal },
      ...columns,
    ];
  });
  protected readonly rows = computed(() => this.groups().map((group) => this.showGroup(group)));
  protected readonly tableLabel = computed(() => {
    const choices = this.filters().flatMap(({ choice }) => choice?.name ?? []);
    return [`${this.analysis().name} by ${this.grouping()}`, ...choices].join(', ');
  });

  /** Explains why there is nothing to show, such as `Ilvara did no damage to Ice Queen in this try.` */
  protected readonly nothing = computed(() => {
    if (this.groups().length > 0) {
      return '';
    }
    const { amount, verb, preposition } = this.analysis();
    const [player, ability, unit] = this.filters().map(({ choice }) => choice?.name);
    const what = `${ability ? `${ability} ` : ''}${amount.toLowerCase()}`;
    const whom = unit ? ` ${preposition} ${unit}` : '';
    const when = isWholeFight(this.range(), this.duration()) ? 'try' : 'part of the fight';
    return `${player ?? 'The raid'} ${verb} no ${what}${whom} in this ${when}.`;
  });

  constructor() {
    // Each change of the range starts the delay again.
    effect((onCleanup) => {
      this.range();
      const timer = setTimeout(() => {
        this.saveRange();
      }, SAVE_DELAY);
      onCleanup(() => {
        clearTimeout(timer);
      });
    });
  }

  /** The back button opens another address. A range that is not saved yet must not follow there. */
  protected forgetRange(): void {
    this.range.set(this.savedRange());
  }

  private saveRange(): void {
    if (!isSameRange(this.range(), this.savedRange())) {
      this.open(writeRange(this.range(), this.duration()), { replaceUrl: true });
    }
  }

  /** Changes the address of the page. */
  protected open(queryParams: Params, extras: NavigationExtras = {}): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      scroll: 'manual',
      ...extras,
    });
  }

  /**
   * Shows only one player, ability, target or source, or all of them again if there is no ID. Changes to
   * another grouping if the table would only have that one.
   */
  protected choose(grouping: Grouping, id?: string): Params {
    const isAlone = id !== undefined && grouping === this.grouping();
    const next = isAlone ? this.nextGrouping() : undefined;
    return { [grouping]: id, by: next ?? this.grouping() };
  }

  /** Every player, so that the list is the same for each analysis. */
  private listPlayers(): FilterOption[] {
    return this.fight()
      .players.filter(({ name }) => name !== undefined)
      .map((player) => ({ id: player.guid, name: namePlayer(player) }))
      .sort((player, other) => player.name.localeCompare(other.name));
  }

  /** The most important ones come first. */
  private listGroups(grouping: Grouping): FilterOption[] {
    return groupHits(this.allHits(), grouping, this.players())
      .sort((group, other) => other.amount - group.amount)
      .map(({ id, name, detail, playerClass }) => ({
        id,
        name: detail && !playerClass ? `${name} (${detail})` : name,
      }));
  }

  private showGroup(group: HitGroup): HitGroup & MeterRow {
    const { playerClass } = group;
    return {
      ...group,
      color: playerClass && `var(--${playerClass.toLowerCase()})`,
      link: this.linkTo(group),
    };
  }

  /**
   * What shows more of a group. There is none for a player without a name, and none if the visitor chose
   * one of everything.
   */
  private linkTo({ id }: HitGroup): Params | undefined {
    const grouping = this.grouping();
    const options = this.filters().find((filter) => filter.grouping === grouping)?.options;
    const isOption = options?.some((option) => option.id === id);
    return isOption && this.nextGrouping() ? this.choose(grouping, id) : undefined;
  }
}
