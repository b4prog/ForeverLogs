import { computed, effect, inject, linkedSignal, type Signal } from '@angular/core';
import type { Params } from '@angular/router';
import type { FilterOption } from '../shared/filter-select';
import type { Grouping } from './group-hits';
import { PageAddress } from './page-address';
import { isSameRange, isWholeFight, readRange, writeRange } from './time-range';

/** In milliseconds. Browsers refuse to change the address of a page too often. */
const SAVE_DELAY = 300;

/** Something that the visitor can choose one of, such as the players. */
export interface Filter {
  grouping: Grouping;
  options: FilterOption[];
}

interface Settings {
  filters: Signal<Filter[]>;
  /** The duration of the fight, in milliseconds. */
  duration: Signal<number>;
  /** What the rows of the table are, unless the visitor chose a single one of them. */
  rows: () => Grouping;
}

/**
 * What the visitor chose to see of a fight: a player or another thing, what the rows of the table are, and a
 * part of the fight. The address of the page has all of it.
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

  /** What the rows of the table are. Without a choice, something that can have more than a single row. */
  readonly grouping = computed(() => {
    const by = this.address.choices().get('by');
    const chosen = this.filters().find(({ grouping }) => grouping === by)?.grouping;
    const open = this.filters().flatMap(({ grouping, choice }) => (choice ? [] : grouping));
    const usual = this.settings.rows();
    return chosen ?? open.find((grouping) => grouping === usual) ?? open[0] ?? usual;
  });

  /** What tells more about a single row: something else that the visitor did not choose one of yet. */
  private readonly nextGrouping = computed(
    () =>
      this.filters().find(({ grouping, choice }) => grouping !== this.grouping() && !choice)
        ?.grouping,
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

  /** Whether the visitor wants to see something. The function gives its ID in each of the groupings. */
  include(idIn: (grouping: Grouping) => string): boolean {
    return this.filters().every(({ grouping, choice }) => !choice || choice.id === idIn(grouping));
  }

  /** Shows only one of something, or all of it again if there is no ID. */
  choose(grouping: Grouping, id?: string): void {
    this.address.change(this.choicesFor(grouping, id));
  }

  /**
   * What shows more of a row. There is none for a row that is no option, such as a player without a name,
   * and none if the visitor chose one of everything.
   */
  linkTo(id: string): Params | undefined {
    const grouping = this.grouping();
    const options = this.filters().find((filter) => filter.grouping === grouping)?.options;
    const isOption = options?.some((option) => option.id === id);
    return isOption && this.nextGrouping() ? this.choicesFor(grouping, id) : undefined;
  }

  /** Changes to another grouping if the table would only have the one that the visitor chose. */
  private choicesFor(grouping: Grouping, id?: string): Params {
    const isAlone = id !== undefined && grouping === this.grouping();
    const next = isAlone ? this.nextGrouping() : undefined;
    return { [grouping]: id, by: next ?? this.grouping() };
  }
}
