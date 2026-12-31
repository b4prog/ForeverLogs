import { computed, type Signal, signal } from '@angular/core';
import type { TimeStrip } from './time-strip';

/** A time on one of the strips, in seconds after the pull. */
interface Place {
  /** The ID of the strip. */
  id: string;
  second: number;
}

/**
 * Lets the visitor read several strips as one, such as those of the rows of a table: all of them mark the same time, and
 * the arrow keys go from one strip to the next one.
 */
export class StripGroup {
  private readonly ids: Signal<readonly string[]>;
  private readonly pointed = signal<Place | undefined>(undefined);
  private readonly focused = signal<Place | undefined>(undefined);
  private readonly lastFocused = signal<string | undefined>(undefined);

  /** Where the visitor reads a strip, with a pointer or with the keyboard. */
  readonly place = computed(() => this.pointed() ?? this.focused());
  /**
   * The strip that the Tab key goes to: the last one that had the focus, or the first one. With a stop for each of
   * them, there would be twice as many on the way to a link.
   */
  readonly tabStop = computed(() => {
    const ids = this.ids();
    return ids.find((id) => id === this.lastFocused()) ?? ids[0];
  });

  /** The IDs are in the order of the strips. */
  constructor(ids: Signal<readonly string[]>) {
    this.ids = ids;
  }

  /** The second is missing when the pointer leaves the strip. */
  point(id: string, second?: number): void {
    this.pointed.set(second === undefined ? undefined : { id, second });
  }

  /** The second is missing when the focus leaves the strip. */
  focus(id: string, second?: number): void {
    if (second === undefined) {
      this.focused.set(undefined);
      return;
    }
    this.focused.set({ id, second });
    this.lastFocused.set(id);
    // A finger or a mouse that does not move no longer matters.
    this.pointed.set(undefined);
  }

  /** Goes on from a strip to another one, at the same time of the fight. */
  goOn(strips: readonly TimeStrip[], strip: TimeStrip, step: number): void {
    strips[strips.indexOf(strip) + step]?.focus(this.focused()?.second ?? 0);
  }
}
