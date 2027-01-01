import { Component, computed, input } from '@angular/core';
import { placeIn, type TimeWindow } from './time-window';
import type { Reader } from './track';

/** Shows next to the pointer what the timeline has at that time. It is for the eye only, and nothing moves for it. */
@Component({
  selector: 'app-reading-label',
  host: {
    'aria-hidden': 'true',
    '[hidden]': '!reading()',
    '[style.left.%]': 'reading()?.place',
    '[style.translate]': 'reading()?.shift',
  },
  template: `{{ reading()?.text }}`,
  styles: `
    :host {
      position: absolute;
      z-index: 2;
      box-sizing: border-box;
      width: max-content;
      max-width: 100%;
      padding: 0.0625rem 0.5rem;
      border: 1px solid var(--border);
      border-radius: 0.375rem;
      background: var(--surface);
      font-size: 0.75rem;
      font-variant-numeric: tabular-nums;
      pointer-events: none;
    }
    :host([hidden]) {
      display: none;
    }
  `,
})
export class ReadingLabel {
  readonly read = input.required<Reader>();
  readonly window = input.required<TimeWindow>();
  /** The time that the pointer reads, in milliseconds. Missing if it reads nothing here. */
  readonly time = input<number>();
  /** How far away from the pointer something can be, in milliseconds. */
  readonly reach = input(0);

  protected readonly reading = computed(() => {
    const time = this.time();
    const text = time === undefined ? undefined : this.read()(time, this.reach());
    if (time === undefined || text === undefined) {
      return undefined;
    }
    const place = placeIn(this.window(), time);
    return { text, place, shift: `${(-place).toString()}%` };
  });
}
