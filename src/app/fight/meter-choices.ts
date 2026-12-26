import { computed, effect, inject, linkedSignal, type Signal } from '@angular/core';
import type { Params } from '@angular/router';
import type { Player } from '../combat-log/fight';
import type { FilterOption } from '../shared/filter-select';
import type { Grouping } from './group-hits';
import { namePlayer, sortNamed } from './name-player';
import { PageAddress } from './page-address';
import type { ChartLine } from './time-chart';
import { isSameRange, isWholeFight, readRange, writeRange } from './time-range';

/** In milliseconds. Browsers refuse to change the address of a page too often. */
const SAVE_DELAY = 300;

/** With more lines, nobody could follow a single one of them. `styles.css` has a color for each. */
export const MAX_COMPARED = 6;

/** One of several things, such as a player. */
export interface ChoiceOption extends FilterOption {
  /** Whether this stands for several of them, so that a table can still tell them apart. */
  hasSeveral?: boolean;
}

/** Something that the visitor can choose one of, such as the players. */
export interface Filter {
  grouping: Grouping;
  options: ChoiceOption[];
}

interface Settings {
  filters: Signal<Filter[]>;
  /** The raid, whose players the chart can compare. */
  players: Signal<readonly Player[]>;
  /** The duration of the fight, in milliseconds. */
  duration: Signal<number>;
  /** What the rows of the table are, unless the visitor chose a single one of them. */
  rows: () => Grouping;
}

/**
 * What the visitor chose to see of a fight: a player or another thing, what the rows of the table are, and a
 * part of the fight. The chart can also compare some players. The address of the page has all of it.
 *
 * It injects that address, so a component has to create it together with its own fields.
 */
export class MeterChoices {
  private readonly address = inject(PageAddress);
  private readonly settings: Settings;

  /** What the visitor can choose one of, with the choice. */
  readonly filters = computed(() =>
    this.settings.filters().map(({ grouping, options }) => {
      const choice = this.address.choices().get(grouping);
      return { grouping, options, choice: options.find(({ id }) => id === choice) };
    }),
  );
  /** The names of all the choices, such as the one of the player. */
  readonly names = computed(() => this.filters().flatMap(({ choice }) => choice?.name ?? []));

  /** The players that the chart can compare, by name. None if the view has nothing to filter by player. */
  readonly comparable = computed(() => {
    const hasPlayers = this.filters().some(({ grouping }) => grouping === 'player');
    return hasPlayers ? sortNamed(this.settings.players()) : [];
  });
  /** The players that the chart compares, in the order in which the visitor chose them. */
  readonly compared = computed(() => {
    const guids = new Set(this.address.choices().get('compare')?.split(','));
    const players = [...guids].flatMap(
      (guid) => this.comparable().find((player) => player.guid === guid) ?? [],
    );
    return players.slice(0, MAX_COMPARED);
  });

  /**
   * The number of the color of each compared player, by GUID. Players keep theirs when the visitor adds or
   * removes others. It is not the color of the class, because the visitor often compares players of one class.
   */
  private readonly colors = linkedSignal<readonly Player[], ReadonlyMap<string, number>>({
    source: this.compared,
    computation: (players, previous) => {
      const colors = new Map<string, number>();
      for (const { guid } of players) {
        const color = previous?.value.get(guid);
        if (color !== undefined) {
          colors.set(guid, color);
        }
      }
      for (const { guid } of players.filter((player) => !colors.has(player.guid))) {
        colors.set(guid, findFree([...colors.values()]));
      }
      return colors;
    },
  });

  /** What the rows of the table are. Without a choice, something that can have more than a single row. */
  readonly grouping = computed(() => {
    const by = this.address.choices().get('by');
    const chosen = this.filters().find(({ grouping }) => grouping === by)?.grouping;
    const open = this.filters().flatMap(({ grouping, choice }) =>
      isSingle(choice) ? [] : grouping,
    );
    const usual = this.settings.rows();
    return chosen ?? open.find((grouping) => grouping === usual) ?? open[0] ?? usual;
  });

  /** What tells more about a single row: something else that the visitor did not choose one of yet. */
  private readonly nextGrouping = computed(
    () =>
      this.filters().find(
        ({ grouping, choice }) => grouping !== this.grouping() && !isSingle(choice),
      )?.grouping,
  );

  /** In milliseconds. */
  readonly duration = computed(() => this.settings.duration());
  private readonly savedRange = computed(
    () => {
      const choices = this.address.choices();
      return readRange(choices.get('from'), choices.get('to'), this.duration());
    },
    { equal: isSameRange },
  );
  readonly range = linkedSignal(() => this.savedRange());
  /** What the address has for this range, or will have once it stays the same for a while. */
  readonly rangeChoices = computed(() => writeRange(this.range(), this.duration()));
  /** What the range is, for a sentence such as `Nobody died in this try.` */
  readonly rangeName = computed(() =>
    isWholeFight(this.range(), this.duration()) ? 'try' : 'part of the fight',
  );

  constructor(settings: Settings) {
    this.settings = settings;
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
  forgetRange(): void {
    this.range.set(this.savedRange());
  }

  private saveRange(): void {
    if (!isSameRange(this.range(), this.savedRange())) {
      this.address.change(this.rangeChoices(), { replaceUrl: true });
    }
  }

  /**
   * Whether the visitor wants to see something. The function gives its ID in each of the groupings. A
   * player that the chart compares takes the place of the one that the visitor chose.
   */
  include(idIn: (grouping: Grouping) => string, compared?: string): boolean {
    return this.filters().every(({ grouping, choice }) => {
      const id = (grouping === 'player' ? compared : undefined) ?? choice?.id;
      return id === undefined || id === idIn(grouping);
    });
  }

  /** Compares these players on the chart, or shows what the visitor chose again if there is none. */
  compare(guids: readonly string[]): void {
    this.address.change({ compare: guids.join(',') || null }, { replaceUrl: true });
  }

  /**
   * The lines of the chart: one for each compared player, or a single one for what the visitor chose. The
   * function gives the values of a player, or of that choice.
   */
  drawLines(valuesOf: (compared?: string) => number[]): ChartLine[] {
    const lines = this.compared().map(({ guid, name }) => ({
      id: guid,
      name: namePlayer(name),
      color: `var(--line-${(this.colors().get(guid) ?? 1).toString()})`,
      values: valuesOf(guid),
    }));
    return lines.length > 0 ? lines : [{ id: '', values: valuesOf() }];
  }

  /** Shows only one of something, or all of it again if there is no ID. */
  choose(grouping: Grouping, id?: string): void {
    this.address.change(this.choicesFor(grouping, id));
  }

  /**
   * What shows more of a row. There is none for a row that is no option, such as a player without a name,
   * and none if the visitor chose one of everything.
   */
  linkTo(id: string, grouping = this.grouping()): Params | undefined {
    return this.findOption(grouping, id) && this.nextGrouping()
      ? this.choicesFor(grouping, id)
      : undefined;
  }

  /** Changes to another grouping if the table would only have the one that the visitor chose. */
  private choicesFor(grouping: Grouping, id?: string): Params {
    const isAlone = grouping === this.grouping() && isSingle(this.findOption(grouping, id));
    const next = isAlone ? this.nextGrouping() : undefined;
    return { [grouping]: id, by: next ?? this.grouping() };
  }

  private findOption(grouping: Grouping, id?: string): ChoiceOption | undefined {
    const options = this.filters().find((filter) => filter.grouping === grouping)?.options;
    return options?.find((option) => option.id === id);
  }
}

/** Whether a table of what the visitor chose would only have a single row. */
function isSingle(choice?: ChoiceOption): boolean {
  return choice !== undefined && !choice.hasSeveral;
}

/** The first number from 1 that is not among these. */
function findFree(numbers: readonly number[]): number {
  let number = 1;
  while (numbers.includes(number)) {
    number += 1;
  }
  return number;
}
