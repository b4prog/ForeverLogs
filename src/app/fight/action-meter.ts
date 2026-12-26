import { Component, computed, inject, input } from '@angular/core';
import type { Fight } from '../combat-log/fight';
import type { FilterOption } from '../shared/filter-select';
import type { Action } from './action';
import type { ActionView } from './action-view';
import { countTimes } from './chart-scale';
import { FailedCasts } from './failed-casts';
import { formatWhole } from './format-number';
import {
  type ActionSums,
  addUpActions,
  describeAction,
  describeTarget,
  nameAction,
  type Named,
} from './group-actions';
import { collect, type Grouping, nameOption } from './group-hits';
import { LinkGroup } from './link-group';
import { MeterChoices } from './meter-choices';
import { type MeterColumn, type MeterRow, MeterTable } from './meter-table';
import { GROUPING_NAMES, type GroupingNames, MeterView } from './meter-view';
import { classColor, listPlayers } from './name-player';
import { PageAddress } from './page-address';
import { countSeconds, measureFight } from './time-range';
import { MarkTimeline } from './timeline';

type ActionRow = MeterRow & ActionSums;

/** Shows the casts, the interrupts or the dispels of a fight: who did what, when and how often. */
@Component({
  selector: 'app-action-meter',
  imports: [FailedCasts, LinkGroup, MeterTable, MeterView],
  providers: [PageAddress],
  template: `
    @let view = this.view();
    <h2 class="visually-hidden">{{ view.name }}</h2>
    <app-link-group [label]="view.question" [options]="sides()" [current]="side().id" />
    <app-meter-view
      [fight]="fight()"
      [choices]="choices"
      [names]="names()"
      [amount]="view.name"
      [chart]="chart()"
      [nothing]="nothing()"
      [note]="note()"
    >
      @if (rows().length > 0) {
        <app-meter-table
          [label]="tableLabel()"
          [nameLabel]="names()[choices.grouping()].one"
          [columns]="columns()"
          [rows]="rows()"
          [total]="total()"
          [range]="choices.range()"
        />
      }
    </app-meter-view>
    <app-failed-casts [fight]="fight()" [casts]="failedCasts()" [choices]="choices" />
  `,
  styles: `
    app-link-group {
      margin-bottom: 1.25rem;
    }
  `,
})
export class ActionMeter {
  private readonly address = inject(PageAddress);

  readonly fight = input.required<Fight>();
  readonly view = input.required<ActionView>();

  /** The links to both sides. Only the player that the visitor chose also fits the other one. */
  protected readonly sides = computed(() =>
    this.view().sides.map(({ id, name }) => ({
      id,
      name,
      choices: { on: id, by: null, ability: null, target: null, source: null },
    })),
  );
  protected readonly side = computed(() => {
    const [raid, enemies] = this.view().sides;
    return this.address.choices().get('on') === enemies.id ? enemies : raid;
  });
  protected readonly names = computed<GroupingNames>(() =>
    this.side().isEnemy ? { ...GROUPING_NAMES, player: GROUPING_NAMES.target } : GROUPING_NAMES,
  );

  /** By GUID. */
  private readonly players = computed(
    () => new Map(this.fight().players.map((player) => [player.guid, player])),
  );
  private readonly allActions = computed(() => this.side().list(this.fight()));
  protected readonly failedCasts = computed(() => this.side().listFailed?.(this.fight()) ?? []);

  protected readonly choices = new MeterChoices({
    filters: computed(() => {
      const hasAny = this.allActions().length + this.failedCasts().length > 0;
      return (hasAny ? this.side().groupings : []).map((grouping) => ({
        grouping,
        options: grouping === 'player' ? this.listPlayers() : this.listGroups(grouping),
      }));
    }),
    players: computed(() => this.fight().players),
    duration: computed(() => measureFight(this.fight())),
    rows: () => this.side().rows,
  });
  readonly rangeChoices = this.choices.rangeChoices;

  /** What the visitor already knows about each row of the table. */
  private readonly known = computed(() => {
    const chosen = this.choices.filters().filter(({ choice }) => choice);
    return new Set([this.choices.grouping(), ...chosen.map(({ grouping }) => grouping)]);
  });
  /** Missing if the table would need what the log does not tell about them. */
  private readonly undone = computed(() => {
    const undone = this.side().undone;
    return undone && !this.known().has(undone.unknown) ? undone : undefined;
  });

  /** What the visitor chose of the whole fight. The timelines show it. */
  private readonly actions = computed(() => {
    const hasUndone = this.undone() !== undefined;
    return this.findActions().filter(({ isDone }) => isDone || hasUndone);
  });
  protected readonly chart = computed(() => {
    const lines = this.choices.drawLines((compared) => {
      const times = this.findActions(compared).flatMap(({ isDone, time }) => (isDone ? time : []));
      return countTimes(times, this.choices.duration());
    });
    return this.actions().length + this.choices.compared().length > 0
      ? { label: this.view().name, lines }
      : undefined;
  });
  private readonly groups = computed(() => {
    const [grouping, duration] = [this.choices.grouping(), this.choices.duration()];
    const undone = this.undone()?.text ?? '';
    return collect(this.actions(), (action) => this.nameOf(action, grouping)).map(
      ({ name, things }) => {
        const isKnown = this.known().has('ability');
        const marks = things.map((action) => ({
          ...action,
          text: this.describe(action),
          spellId: isKnown ? undefined : action.spell.id,
        }));
        return { name, actions: things, timeline: new MarkTimeline(marks, undone, duration) };
      },
    );
  });

  /** What the visitor chose of a part of the fight. */
  protected readonly rows = computed(() => {
    const rows = this.groups().map(({ name, actions, timeline }): ActionRow => {
      const { id, detail, playerClass, spellId } = name;
      const color = classColor(playerClass);
      const row = { id, name: name.name, detail, playerClass, spellId, color, timeline };
      return { ...row, link: this.choices.linkTo(id), ...this.addUp(actions) };
    });
    return rows.filter(({ count, undone }) => count + undone > 0);
  });
  protected readonly total = computed<ActionRow>(() => ({
    id: '',
    name: 'Total',
    ...this.addUp(this.actions()),
  }));
  protected readonly columns = computed<MeterColumn<ActionRow>[]>(() => {
    const undone = this.undone();
    const seconds = countSeconds(this.choices.range(), this.choices.duration());
    const last = undone && { label: undone.label, value: (row: ActionRow) => row.undone };
    return [
      { label: this.view().name, value: ({ count }) => count, format: formatWhole },
      ...this.side().columns(seconds),
      ...(last ? [{ ...last, format: formatWhole }] : []),
    ];
  });
  protected readonly tableLabel = computed(() => {
    const rows = this.names()[this.choices.grouping()].one.toLowerCase();
    const title = `${this.view().name} of ${this.side().everyone.toLowerCase()} by ${rows}`;
    return [title, ...this.choices.names()].join(', ');
  });

  protected readonly note = computed(() =>
    [this.side().note, this.undone()?.note].filter((note) => note).join(' '),
  );

  /** Explains why there is nothing to show, such as `Ilvara did not cast Renew on Morthan in this try.` */
  protected readonly nothing = computed(() => {
    if (this.rows().length > 0) {
      return '';
    }
    const { verb } = this.view();
    const { who, whom, everyone } = this.side();
    const choiceOf = (grouping: Grouping) =>
      this.choices.filters().find((filter) => filter.grouping === grouping)?.choice;
    const [author, ability] = [choiceOf(who), choiceOf('ability')];
    const what = ability ? `did not ${verb.didNot} ${ability.name}` : `${verb.did} nothing`;
    const where = describeTarget(choiceOf(whom), this.view());
    return `${author?.name ?? everyone} ${what}${where} in this ${this.choices.rangeName()}.`;
  });

  /** Finds what the visitor chose, or the same of a player that the chart compares. */
  private findActions(compared?: string): Action[] {
    return this.allActions().filter((action) =>
      this.choices.include((grouping) => this.nameOf(action, grouping).id, compared),
    );
  }

  private nameOf(action: Named, grouping: Grouping) {
    return nameAction(action, grouping, this.side(), this.players());
  }

  private describe(action: Action): string {
    return describeAction(action, this.view(), this.side(), this.known(), this.players());
  }

  private addUp(actions: readonly Action[]): ActionSums {
    return addUpActions(actions, this.choices.range(), this.choices.duration());
  }

  /** Every player, even those who do nothing here. The enemies can also have other targets. */
  private listPlayers(): FilterOption[] {
    const others = this.listGroups('player').filter(({ id }) => !this.players().has(id));
    return [...listPlayers(this.fight()), ...others];
  }

  /** In the order of their names, because there can be more than a hundred. */
  private listGroups(grouping: Grouping): FilterOption[] {
    return collect(this.listNamed(grouping), (action) => this.nameOf(action, grouping))
      .map(({ name }) => ({ id: name.id, name: nameOption(name) }))
      .sort((option, other) => option.name.localeCompare(other.name));
  }

  /** Lists what has a name in a filter. The abilities also have those that only failed. */
  private listNamed(grouping: Grouping): readonly Named[] {
    const unknown = this.side().undone?.unknown;
    const known = this.allActions().filter(({ isDone }) => isDone || grouping !== unknown);
    return grouping === 'ability' ? [...known, ...this.failedCasts()] : known;
  }
}
