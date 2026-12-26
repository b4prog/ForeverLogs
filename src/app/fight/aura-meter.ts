import { Component, computed, inject, input } from '@angular/core';
import type { Fight } from '../combat-log/fight';
import { type AuraSpan, findAuras } from '../combat-log/find-auras';
import type { FilterOption } from '../shared/filter-select';
import { type AuraView, SIDES } from './aura-view';
import { findHighest } from './chart-scale';
import { formatDecimal, formatPercentage, formatWhole } from './format-number';
import {
  addUpAuras,
  type AuraSums,
  countAuras,
  findUnit,
  groupAuras,
  nameAura,
} from './group-auras';
import { type Grouping, nameOption } from './group-hits';
import { LinkGroup } from './link-group';
import { MeterChoices } from './meter-choices';
import { type MeterColumn, type MeterRow, MeterTable } from './meter-table';
import { GROUPING_NAMES, type GroupingNames, MeterView } from './meter-view';
import { classColor, listPlayers } from './name-player';
import { PageAddress } from './page-address';
import { measureFight } from './time-range';
import { CountTimeline } from './timeline';

type AuraRow = MeterRow & AuraSums;
type Column = MeterColumn<AuraRow>;

const UPTIME: Column = {
  label: 'Uptime',
  value: ({ uptime }) => uptime,
  format: formatPercentage,
};

const COUNT: Column = { label: 'Count', value: ({ count }) => count, format: formatWhole };

const TARGETS: Column = {
  label: 'Targets',
  value: ({ targets }) => targets,
  format: formatWhole,
};

/** They stay empty for an aura that does not stack. */
const STACKS: readonly Column[] = [
  {
    label: 'Average stacks',
    value: ({ averageStacks }) => averageStacks,
    format: (value) => (value > 0 ? formatDecimal(value) : ''),
  },
  {
    label: 'Most stacks',
    value: ({ mostStacks }) => mostStacks,
    format: (value) => (value > 0 ? formatWhole(value) : ''),
  },
];

/** Shows the buffs or the debuffs of a fight: who had them, when, and how much of the time. */
@Component({
  selector: 'app-aura-meter',
  imports: [LinkGroup, MeterTable, MeterView],
  providers: [PageAddress],
  template: `
    @let view = this.view();
    <h2 class="visually-hidden">{{ view.name }}</h2>
    <app-link-group [label]="view.name + ' on'" [options]="sides" [current]="side().id" />
    <app-meter-view
      [fight]="fight()"
      [choices]="choices"
      [names]="names()"
      [amount]="view.name"
      [chart]="chart()"
      [nothing]="nothing()"
      note="Uptime is how much of the time at least one was active. The count has each time that it was applied or renewed, and those that were already active at the start."
    >
      @if (rows().length > 0) {
        <app-meter-table
          [label]="tableLabel()"
          [nameLabel]="names()[choices.grouping()].one"
          [columns]="columns()"
          [rows]="rows()"
          [range]="choices.range()"
        />
      }
    </app-meter-view>
  `,
  styles: `
    app-link-group {
      margin-bottom: 1.25rem;
    }
  `,
})
export class AuraMeter {
  private readonly address = inject(PageAddress);

  readonly fight = input.required<Fight>();
  readonly view = input.required<AuraView>();

  protected readonly names = computed<GroupingNames>(() => {
    const { name, one } = this.view();
    return { ...GROUPING_NAMES, ability: { one, all: `All ${name.toLowerCase()}` } };
  });

  /** The links to both sides. Only the player that the visitor chose also fits the other one. */
  protected readonly sides = SIDES.map(({ id, name }) => ({
    id,
    name,
    choices: { on: id, ability: null, target: null, source: null },
  }));
  protected readonly side = computed(() => {
    const chosen = this.address.choices().get('on');
    return SIDES.find(({ id }) => id === chosen) ?? this.view().side;
  });

  /** By GUID. */
  private readonly players = computed(
    () => new Map(this.fight().players.map((player) => [player.guid, player])),
  );
  private readonly allAuras = computed(() => findAuras(this.fight()));
  private readonly aurasOfSide = computed(() => {
    const [view, side] = [this.view(), this.side()];
    return this.allAuras().filter(
      ({ type, isOnEnemy }) => type === view.type && isOnEnemy === side.isEnemy,
    );
  });

  protected readonly choices = new MeterChoices({
    filters: computed(() =>
      (this.aurasOfSide().length > 0 ? this.side().groupings : []).map((grouping) => ({
        grouping,
        options: grouping === 'player' ? listPlayers(this.fight()) : this.listGroups(grouping),
      })),
    ),
    players: computed(() => this.fight().players),
    duration: computed(() => measureFight(this.fight())),
    rows: () => 'ability',
  });
  readonly rangeChoices = this.choices.rangeChoices;

  /** What the visitor chose of the whole fight. The timelines show it. */
  private readonly auras = computed(() => this.chooseAuras());
  protected readonly chart = computed(() => {
    const duration = this.choices.duration();
    const compared = this.choices.compared();
    // All lines have to count the same, or the chart could not compare them.
    const unit = findUnit(
      compared.length > 0 ? compared.flatMap(({ guid }) => this.chooseAuras(guid)) : this.auras(),
    );
    const label = unit === 'stacks' ? 'Stacks' : `Active ${this.view().name.toLowerCase()}`;
    const lines = this.choices.drawLines((guid) =>
      findHighest(countAuras(this.chooseAuras(guid), duration, unit).periods, duration),
    );
    return this.auras().length + compared.length > 0 ? { label, lines } : undefined;
  });
  private readonly groups = computed(() => {
    const [grouping, duration] = [this.choices.grouping(), this.choices.duration()];
    return groupAuras(this.auras(), grouping, this.players(), duration).map((group) => ({
      ...group,
      timeline: new CountTimeline(group, duration),
    }));
  });

  /** What the visitor chose of a part of the fight. */
  protected readonly rows = computed(() => {
    const [range, duration] = [this.choices.range(), this.choices.duration()];
    const rows = this.groups().map((group): AuraRow => {
      const { id, name, detail, playerClass, spellId, timeline } = group;
      return {
        id,
        name,
        detail,
        playerClass,
        spellId,
        color: classColor(playerClass),
        link: this.choices.linkTo(id),
        timeline,
        ...addUpAuras(group, range, duration),
      };
    });
    return rows.filter(({ count }) => count > 0);
  });
  protected readonly columns = computed(() => {
    const [player] = this.choices.filters();
    // On the raid, the auras of a player have no other targets than the player and their pets.
    const isSingle = this.choices.grouping() === 'player' || player?.choice !== undefined;
    const hasStacks = this.rows().some(({ mostStacks }) => mostStacks > 0);
    return [
      UPTIME,
      COUNT,
      ...(isSingle && !this.side().isEnemy ? [] : [TARGETS]),
      ...(hasStacks ? STACKS : []),
    ];
  });
  protected readonly tableLabel = computed(() => {
    const grouping = this.choices.grouping();
    const title = `${this.view().name} on ${this.side().name.toLowerCase()}`;
    const rows = grouping === 'ability' ? title : `${title} by ${grouping}`;
    return [rows, ...this.choices.names()].join(', ');
  });

  /** Explains why there is nothing to show, such as `Ilvara had no Renew from Morthan in this try.` */
  protected readonly nothing = computed(() => {
    if (this.rows().length > 0) {
      return '';
    }
    const { isEnemy, everyone } = this.side();
    const [player, aura, unit] = this.choices.filters().map(({ choice }) => choice?.name);
    const owner = isEnemy ? unit : player;
    const caster = isEnemy ? player : unit;
    const what = aura ?? this.view().name.toLowerCase();
    const whose = caster ? `${what} from ${caster}` : what;
    return `${owner ?? everyone} had no ${whose} in this ${this.choices.rangeName()}.`;
  });

  /** Finds what the visitor chose, or the same of a player that the chart compares. */
  private chooseAuras(compared?: string): AuraSpan[] {
    const players = this.players();
    return this.aurasOfSide().filter((aura) =>
      this.choices.include((grouping) => nameAura(aura, grouping, players).id, compared),
    );
  }

  /** In the order of their names, because there can be more than a hundred. */
  private listGroups(grouping: Grouping): FilterOption[] {
    const players = this.players();
    const names = this.aurasOfSide().map((aura) => nameAura(aura, grouping, players));
    return [...new Map(names.map((name) => [name.id, name])).values()]
      .map((name) => ({ id: name.id, name: nameOption(name) }))
      .sort((option, other) => option.name.localeCompare(other.name));
  }
}
