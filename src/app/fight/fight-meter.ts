import { Component, computed, input } from '@angular/core';
import type { Fight } from '../combat-log/fight';
import type { Hit } from '../combat-log/hit';
import type { Analysis } from './analysis';
import { countPerSecond } from './chart-scale';
import { formatDecimal, formatPercentage, formatWhole } from './format-number';
import {
  addGroups,
  groupHits,
  type Grouping,
  type HitGroup,
  nameGroup,
  nameOption,
} from './group-hits';
import { type ChoiceOption, MeterChoices } from './meter-choices';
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
      [fight]="fight()"
      [choices]="choices"
      [amount]="analysis.amount"
      [chart]="chart()"
      [nothing]="nothing()"
      [note]="note()"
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
      @if (details(); as details) {
        <h3>{{ detailTitle() }}</h3>
        <app-meter-table
          [label]="detailLabel()"
          [nameLabel]="names[details].one"
          [columns]="columns()"
          [rows]="detailRows()"
        />
      }
    </app-meter-view>
  `,
  styles: `
    h3 {
      margin-block: 2rem 0.75rem;
      font-size: 1rem;
    }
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
  /** Missing if the analysis has none, or none for this fight. */
  private readonly abilitySet = computed(() => {
    const { abilitySet } = this.analysis();
    return abilitySet?.isKnown(this.fight()) ? abilitySet : undefined;
  });
  private readonly hitsOfSet = computed(() =>
    this.abilitySet()?.find(this.fight(), this.allHits()),
  );

  protected readonly choices = new MeterChoices({
    filters: computed(() =>
      (this.allHits().length > 0 ? this.analysis().groupings : []).map((grouping) => ({
        grouping,
        options: grouping === 'player' ? listPlayers(this.fight()) : this.listGroups(grouping),
      })),
    ),
    players: computed(() => this.fight().players),
    duration: computed(() => measureFight(this.fight())),
    rows: () => 'player',
  });
  readonly rangeChoices = this.choices.rangeChoices;

  /** The set of abilities that the visitor chose. Missing for a single ability and for all of them. */
  private readonly chosenSet = computed(() => {
    const set = this.abilitySet();
    const ability = this.choices.filters().find(({ grouping }) => grouping === 'ability')?.choice;
    return set && ability?.id === set.id ? set : undefined;
  });
  protected readonly note = computed(() =>
    [this.chosenSet()?.note, this.analysis().note].filter((note) => note).join(' '),
  );

  /** What the visitor chose of the whole fight. */
  private readonly hits = computed(() => this.findHits());
  protected readonly chart = computed(() => {
    const lines = this.choices.drawLines((compared) =>
      countPerSecond(compared ? this.findHits(compared) : this.hits(), this.choices.duration()),
    );
    return this.hits().length + this.choices.compared().length > 0
      ? { label: `${this.analysis().amount} per second`, lines }
      : undefined;
  });

  /** What the visitor chose of a part of the fight. The table shows it. */
  private readonly hitsInRange = computed(() => {
    const [range, duration] = [this.choices.range(), this.choices.duration()];
    return this.hits().filter(({ time }) => isInRange(time, range, duration));
  });
  private readonly groups = computed(() =>
    groupHits(this.hitsInRange(), this.choices.grouping(), this.players()),
  );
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
  protected readonly rows = computed(() => this.toRows(this.groups(), this.choices.grouping()));
  protected readonly tableLabel = computed(() =>
    [`${this.analysis().name} by ${this.choices.grouping()}`, ...this.choices.names()].join(', '),
  );

  /** What the second table groups the hits by. Missing if the first one or a filter already has it. */
  protected readonly details = computed(() => {
    const { details } = this.analysis();
    const filters = this.choices.filters();
    const player = filters.find(({ grouping }) => grouping === 'player')?.choice;
    const isOpen = filters.some(({ grouping, choice }) => grouping === details && !choice);
    const isMissing = isOpen && details !== this.choices.grouping();
    return player && isMissing && this.hitsInRange().length > 0 ? details : undefined;
  });
  /** How much of the healing of a player went to each target, or came from each healer. */
  protected readonly detailRows = computed(() => {
    const details = this.details();
    return details
      ? this.toRows(groupHits(this.hitsInRange(), details, this.players()), details)
      : [];
  });
  protected readonly detailTitle = computed(
    () => `${this.analysis().name} by ${this.details() ?? ''}`,
  );
  protected readonly detailLabel = computed(() =>
    [this.detailTitle(), ...this.choices.names()].join(', '),
  );

  /** Explains why there is nothing to show, such as `Ilvara did no damage to Ice Queen in this try.` */
  protected readonly nothing = computed(() => {
    if (this.groups().length > 0) {
      return '';
    }
    const { amount, verb, preposition } = this.analysis();
    const [player, ability, unit] = this.choices.filters().map(({ choice }) => choice?.name);
    const name = ability ? `${ability} ${amount.toLowerCase()}` : amount.toLowerCase();
    const what = this.chosenSet()?.name.toLowerCase() ?? name;
    const whom = unit ? ` ${preposition} ${unit}` : '';
    return `${player ?? 'The raid'} ${verb} no ${what}${whom} in this ${this.choices.rangeName()}.`;
  });

  /** Finds what the visitor chose, or the same of a player that the chart compares. */
  private findHits(compared?: string): Hit[] {
    const [players, set] = [this.players(), this.chosenSet()];
    const hits = set ? [...(this.hitsOfSet() ?? [])] : this.allHits();
    return hits.filter((hit) =>
      this.choices.include(
        (grouping) =>
          set && grouping === 'ability' ? set.id : nameGroup(hit, grouping, players).id,
        compared,
      ),
    );
  }

  private toRows(groups: readonly HitGroup[], grouping: Grouping): (HitGroup & MeterRow)[] {
    return groups.map((group) => ({
      ...group,
      color: classColor(group.playerClass),
      link: this.choices.linkTo(group.id, grouping),
    }));
  }

  /** The most important ones come first. */
  private listGroups(grouping: Grouping): ChoiceOption[] {
    const set = grouping === 'ability' ? this.abilitySet() : undefined;
    const groups = groupHits(this.allHits(), grouping, this.players())
      .sort((group, other) => other.amount - group.amount)
      .map((group) => ({ id: group.id, name: nameOption(group) }));
    return set ? [{ id: set.id, name: set.name, hasSeveral: true }, ...groups] : groups;
  }
}
