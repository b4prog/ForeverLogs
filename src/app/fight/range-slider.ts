import { Component, computed, input, model, output } from '@angular/core';
import { toPercent } from './chart-scale';
import { formatTime, lastSecond, type TimeRange } from './time-range';

/** Lets the visitor move the start and the end of a part of the fight, right under a chart of the whole fight. */
@Component({
  selector: 'app-range-slider',
  host: { role: 'group', 'aria-label': 'Part of the fight' },
  template: `
    <div
      [style.left.%]="toPercent(range().from)"
      [style.right.%]="100 - toPercent(range().to)"
    ></div>
    @for (end of ends(); track end.key) {
      <input
        #input
        type="range"
        [attr.aria-label]="end.label"
        [attr.aria-valuetext]="formatTime(end.value)"
        [min]="end.min"
        [max]="end.max"
        [value]="end.value"
        [style.--min]="toPercent(end.min) + '%'"
        [style.--max]="toPercent(end.max) + '%'"
        (input)="moveEnd(end.key, input.valueAsNumber)"
        (focus)="focused.emit(end.key)"
        (blur)="focused.emit(undefined)"
      />
    }
  `,
  styles: `
    /* The ends stick out by half of their width. */
    :host {
      display: block;
      position: relative;
      height: 1.5rem;
    }
    div {
      position: absolute;
      top: calc(50% - 2px);
      border-top: 4px solid var(--accent);
    }
    input {
      position: absolute;
      top: 0;
      left: calc(var(--min) - 0.75rem);
      width: calc(var(--max) - var(--min) + 1.5rem);
      height: 100%;
      margin: 0;
      appearance: none;
      background: none;
      cursor: pointer;
    }
    input:focus-visible {
      outline: none;
    }
    /* The border is only visible in the high contrast mode of Windows. It makes the end easy to grab. */
    input::-webkit-slider-thumb {
      box-sizing: border-box;
      width: 1.5rem;
      height: 1.5rem;
      border: 0.25rem solid transparent;
      border-radius: 50%;
      appearance: none;
      background: var(--accent) padding-box;
    }
    input::-moz-range-thumb {
      box-sizing: border-box;
      width: 1.5rem;
      height: 1.5rem;
      border: 0.25rem solid transparent;
      border-radius: 50%;
      background: var(--accent) padding-box;
    }
    input:focus-visible::-webkit-slider-thumb {
      outline: 2px solid var(--link);
    }
    input:focus-visible::-moz-range-thumb {
      outline: 2px solid var(--link);
    }
  `,
})
export class RangeSlider {
  /** The duration of the fight, in milliseconds. */
  readonly duration = input.required<number>();
  readonly range = model.required<TimeRange>();

  /** The end that has the focus, or nothing when it leaves. */
  readonly focused = output<keyof TimeRange | undefined>();

  protected readonly formatTime = formatTime;

  /** There are two inputs, which meet in the middle of the range. So its ends never cross. */
  protected readonly ends = computed(() => {
    const { from, to } = this.range();
    const middle = (from + to) / 2;
    const last = lastSecond(this.duration());
    return [
      { key: 'from', label: 'Start', value: from, min: 0, max: Math.floor(middle) },
      { key: 'to', label: 'End', value: to, min: Math.ceil(middle), max: last },
    ] as const;
  });

  protected toPercent(second: number): number {
    return toPercent(second, this.duration());
  }

  protected moveEnd(end: keyof TimeRange, second: number): void {
    this.range.update((range) => ({ ...range, [end]: second }));
  }
}
