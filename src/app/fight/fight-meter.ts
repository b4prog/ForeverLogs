import { Component, computed, input } from '@angular/core';
import type { Fight } from '../combat-log/fight';
import type { Analysis } from './analysis';
import { countPerSecond } from './chart-scale';
import type { FilterOption } from '../shared/filter-select';
import { formatDecimal, formatPercentage, formatWhole } from './format-number';
import {
  addGroups,
  groupHits,
  type Grouping,
  type HitGroup,
  nameGroup,
  nameOption,
} from './group-hits';
import { MeterChoices } from './meter-choices';
import { type MeterColumn, type MeterRow, MeterTable } from './meter-table';
import { GROUPING_NAMES, MeterView } from './meter-view';
import { classColor, listPlayers } from './name-player';
import { PageAddress } from './page-address';
import { countSeconds, isInRange, measureFight } from './time-range';

/** Shows an analysis of a fight, such as who hurt which enemies and with what. */
@Component({
  selector: 'app-fight-meter',
  imports: [MeterTable, MeterView],
  providers: [PageAddress],
  template: `
    @let analysis = this.analysis();
    <h2 class="visually-hidden">{{ analysis.name }}</h2>
    <app-meter-view
      [choices]="choices"
      [amount]="analysis.amount"
      [chart]="chart()"
      [nothing]="nothing()"
      [note]="analysis.note"
    >
      @if (rows().length > 0) {
        <app-meter-table
          [label]="tableLabel()"
          [nameLabel]="names[choices.grouping()].one"
          [columns]="columns()"
          [rows]="rows()"
          [total]="total()"
        />
      }
    </app-meter-view>
  `,
})
export class FightMeter {
  readonly fight = input.required<Fight>();
  readonly analysis = input.required<Analysis>();

  protected readonly names = GROUPING_NAMES;

  /** By GUID. */
  private readonly players = computed(
    () => new Map(this.fight().players.map((player) => [player.guid, player])),
  );
  private readonly allHits = computed(() => this.analysis().find(this.fight()));

  protected readonly choices = new MeterChoices({
    filters: computed(() =>
      (this.allHits().length > 0 ? this.analysis().groupings : []).map((grouping) => ({
        grouping,
        options: grouping === 'player' ? listPlayers(this.fight()) : this.listGroups(grouping),
      })),
    ),
    duration: computed(() => measureFight(this.fight())),
    rows: () => 'player',
  });
  readonly rangeChoices = this.choices.rangeChoices;

  /** What the visitor chose of the whole fight. The chart shows it. */
  private readonly hits = computed(() => {
    const players = this.players();
    return this.allHits().filter((hit) =>
      this.choices.include((grouping) => nameGroup(hit, grouping, players).id),
    );
  });
  protected readonly chart = computed(() => {
    const hits = this.hits();
    const label = `${this.analysis().amount} per second`;
    return hits.length > 0
      ? { label, values: countPerSecond(hits, this.choices.duration()) }
      : undefined;
  });

  /** What the visitor chose of a part of the fight. The table shows it. */
  private readonly groups = computed(() => {
    const range = this.choices.range();
    const hits = this.hits().filter(({ time }) => isInRange(time, range, this.choices.duration()));
    return groupHits(hits, this.choices.grouping(), this.players());
  });
  protected readonly total = computed(() => addGroups('Total', this.groups()));

  protected readonly columns = computed<MeterColumn<HitGroup>[]>(() => {
    const { amount: label, columns } = this.analysis();
    const total = this.total().amount || 1;
    const seconds = countSeconds(this.choices.range(), this.choices.duration());
    return [
      { label, value: ({ amount }) => amount, format: formatWhole },
      { label: 'Share', value: ({ amount }) => amount / total, format: formatPercentage },
      { label: 'Per second', value: ({ amount }) => amount / seconds, format: formatDecimal },
      ...columns,
    ];
  });
  protected readonly rows = computed(() =>
    this.groups().map((group): HitGroup & MeterRow => ({
      ...group,
      color: classColor(group.playerClass),
      link: this.choices.linkTo(group.id),
    })),
  );
  protected readonly tableLabel = computed(() =>
    [`${this.analysis().name} by ${this.choices.grouping()}`, ...this.choices.names()].join(', '),
  );

  /** Explains why there is nothing to show, such as `Ilvara did no damage to Ice Queen in this try.` */
  protected readonly nothing = computed(() => {
    if (this.groups().length > 0) {
      return '';
    }
    const { amount, verb, preposition } = this.analysis();
    const [player, ability, unit] = this.choices.filters().map(({ choice }) => choice?.name);
    const what = `${ability ? `${ability} ` : ''}${amount.toLowerCase()}`;
    const whom = unit ? ` ${preposition} ${unit}` : '';
    return `${player ?? 'The raid'} ${verb} no ${what}${whom} in this ${this.choices.rangeName()}.`;
  });

  /** The most important ones come first. */
  private listGroups(grouping: Grouping): FilterOption[] {
    return groupHits(this.allHits(), grouping, this.players())
      .sort((group, other) => other.amount - group.amount)
      .map((group) => ({ id: group.id, name: nameOption(group) }));
  }
}
