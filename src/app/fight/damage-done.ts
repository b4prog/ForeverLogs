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
import { findDamageDone } from '../combat-log/find-damage';
import { creatureId } from '../combat-log/unit';
import { assertNever } from '../shared/assert-never';
import { countPerSecond } from './chart-scale';
import { type FilterOption, FilterSelect } from './filter-select';
import { formatDecimal, formatPercentage, formatWhole } from './format-number';
import { addGroups, groupHits, type Grouping, type HitGroup } from './group-hits';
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

const GROUPINGS: readonly Grouping[] = ['player', 'ability', 'target'];

const GROUPING_NAMES: Readonly<Record<Grouping, string>> = {
  player: 'Player',
  ability: 'Ability',
  target: 'Target',
};

/** In milliseconds. Browsers refuse to change the address of a page too often. */
const SAVE_DELAY = 300;

/**
 * Shows who hurt which enemies, and with what.
 *
 * What the visitor chooses is in the address of the page. So it stays after a refresh, and the back
 * button goes back to the choice before.
 */
@Component({
  selector: 'app-damage-done',
  imports: [FilterSelect, MeterTable, RouterLink, TimeChart],
  host: { '(window:popstate)': 'forgetRange()' },
  template: `
    <h2>Damage done</h2>
    @if (allHits().length > 0) {
      <div class="filters">
        <app-filter-select
          label="Player"
          all="All players"
          [options]="playerOptions()"
          [selected]="player()?.id"
          (chosen)="open(choosePlayer($event))"
        />
        <app-filter-select
          label="Target"
          all="All targets"
          [options]="targets()"
          [selected]="target()?.id"
          (chosen)="open(chooseTarget($event))"
        />
      </div>
    }
    @if (hits().length > 0) {
      <app-time-chart
        label="Damage per second"
        [values]="perSecond()"
        [duration]="duration()"
        [(range)]="range"
      />
      <div class="groupings" role="group" aria-labelledby="damage-by">
        <span id="damage-by">Damage by</span>
        @for (option of groupings; track option) {
          <a
            [routerLink]="[]"
            [queryParams]="{ by: option }"
            queryParamsHandling="merge"
            scroll="manual"
            [attr.aria-current]="option === grouping() || null"
            >{{ groupingNames[option] }}</a
          >
        }
      </div>
    }
    <p role="status">{{ nothing() }}</p>
    @if (rows().length > 0) {
      <app-meter-table
        [label]="tableLabel()"
        [nameLabel]="groupingNames[grouping()]"
        [columns]="columns()"
        [rows]="rows()"
        [total]="total()"
      />
    }
  `,
  styles: `
    h2 {
      margin-block: 2.5rem 1rem;
    }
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
    @media (max-width: 26rem) {
      .groupings span {
        width: 100%;
      }
    }
  `,
})
export class DamageDone {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly address = toSignal(this.route.queryParamMap, { requireSync: true });

  readonly fight = input.required<Fight>();
  protected readonly duration = computed(() => measureFight(this.fight()));

  /** By GUID. */
  private readonly players = computed(
    () => new Map(this.fight().players.map((player) => [player.guid, player])),
  );
  protected readonly allHits = computed(() => findDamageDone(this.fight()));

  protected readonly playerOptions = computed(() =>
    this.fight()
      .players.filter(({ name }) => name !== undefined)
      .map((player) => ({ id: player.guid, name: namePlayer(player) }))
      .sort((player, other) => player.name.localeCompare(other.name)),
  );
  protected readonly targets = computed(() =>
    groupHits(this.allHits(), 'target', this.players()).sort(
      (target, other) => other.amount - target.amount,
    ),
  );

  /** The player that the visitor chose. */
  protected readonly player = computed(() => this.findChoice('player', this.playerOptions()));

  /** The kind of creature that the visitor chose. */
  protected readonly target = computed(() => this.findChoice('target', this.targets()));

  protected readonly groupings = GROUPINGS;
  protected readonly groupingNames = GROUPING_NAMES;
  protected readonly grouping = computed(() => {
    const by = this.address().get('by');
    return GROUPINGS.find((grouping) => grouping === by) ?? 'player';
  });

  private readonly savedRange = computed(
    () => readRange(this.address().get('from'), this.address().get('to'), this.duration()),
    { equal: isSameRange },
  );
  protected readonly range = linkedSignal(() => this.savedRange());

  /** What the visitor chose of the whole fight. The chart shows it. */
  protected readonly hits = computed(() => {
    const [player, target] = [this.player(), this.target()];
    return this.allHits().filter(
      (hit) =>
        (!player || hit.player === player.id) &&
        (!target || creatureId(hit.target.guid) === target.id),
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
    const total = this.total().amount || 1;
    const seconds = countSeconds(this.range(), this.duration());
    return [
      { label: 'Damage', value: ({ amount }) => amount, format: formatWhole },
      { label: 'Share', value: ({ amount }) => amount / total, format: formatPercentage },
      { label: 'Per second', value: ({ amount }) => amount / seconds, format: formatDecimal },
      { label: 'Hits', value: ({ hits }) => hits, format: formatWhole },
      { label: 'Average hit', value: ({ amount, hits }) => amount / hits, format: formatWhole },
      {
        label: 'Critical',
        value: ({ criticalHits, hits }) => criticalHits / hits,
        format: formatPercentage,
      },
    ];
  });
  protected readonly rows = computed(() => this.groups().map((group) => this.showGroup(group)));
  protected readonly tableLabel = computed(() => {
    const choices = [this.player(), this.target()].flatMap((choice) => choice?.name ?? []);
    return [`Damage by ${this.grouping()}`, ...choices].join(', ');
  });

  /** Explains why there is nothing to show. */
  protected readonly nothing = computed(() => {
    if (this.groups().length > 0) {
      return '';
    }
    const who = this.player()?.name ?? 'The raid';
    const target = this.target();
    const when = isWholeFight(this.range(), this.duration()) ? 'try' : 'part of the fight';
    return `${who} did no damage${target ? ` to ${target.name}` : ''} in this ${when}.`;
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

  /** Changes to the abilities if the table would only have the player. */
  protected choosePlayer(player?: string): Params {
    const isAlone = player !== undefined && this.grouping() === 'player';
    return { player, by: isAlone ? 'ability' : this.grouping() };
  }

  /** Changes to who hurt the target, or with what, if the table would only have the target. */
  protected chooseTarget(target?: string): Params {
    const isAlone = target !== undefined && this.grouping() === 'target';
    const next = this.player() ? 'ability' : 'player';
    return { target, by: isAlone ? next : this.grouping() };
  }

  /** Gives what the address has if it is one of the options. */
  private findChoice(name: string, options: readonly FilterOption[]): FilterOption | undefined {
    const choice = this.address().get(name);
    return options.find(({ id }) => id === choice);
  }

  private showGroup(group: HitGroup): HitGroup & MeterRow {
    const { playerClass, pet } = group;
    return {
      ...group,
      detail: playerClass ?? pet,
      color: playerClass && `var(--${playerClass.toLowerCase()})`,
      link: this.linkTo(group),
    };
  }

  /** What shows more of a group. There is none for an ability, or for a player without a name. */
  private linkTo({ id }: HitGroup): Params | undefined {
    const grouping = this.grouping();
    switch (grouping) {
      case 'player':
        return this.playerOptions().some((option) => option.id === id)
          ? this.choosePlayer(id)
          : undefined;
      case 'ability':
        return undefined;
      case 'target':
        return this.chooseTarget(id);
      default:
        return assertNever(grouping);
    }
  }
}
