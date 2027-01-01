import { computed, effect, inject, linkedSignal, type Signal } from '@angular/core';
import { PageAddress } from './page-address';
import { isSameRange, readRange, writeRange } from './time-range';

/** In milliseconds. Browsers refuse to change the address of a page too often. */
const SAVE_DELAY = 300;

/**
 * The part of a fight that the visitor chose. The address of the page has it, as soon as it stays the same for a while.
 *
 * It injects that address, so a component has to create it together with its own fields.
 */
export class SavedRange {
  private readonly address = inject(PageAddress);
  private readonly duration: Signal<number>;

  private readonly saved = computed(
    () => {
      const choices = this.address.choices();
      return readRange(choices.get('from'), choices.get('to'), this.duration());
    },
    { equal: isSameRange },
  );
  readonly range = linkedSignal(() => this.saved());
  /** What the address has for this range, or will have once it stays the same for a while. */
  readonly choices = computed(() => writeRange(this.range(), this.duration()));

  /** The duration of the fight is in milliseconds. */
  constructor(duration: Signal<number>) {
    this.duration = duration;
    // Each change of the range starts the delay again.
    effect((onCleanup) => {
      this.range();
      const timer = setTimeout(() => {
        this.save();
      }, SAVE_DELAY);
      onCleanup(() => {
        clearTimeout(timer);
      });
    });
  }

  /** The back button opens another address. A range that is not saved yet must not follow there. */
  forget(): void {
    this.range.set(this.saved());
  }

  private save(): void {
    if (!isSameRange(this.range(), this.saved())) {
      this.address.change(this.choices(), { replaceUrl: true });
    }
  }
}
