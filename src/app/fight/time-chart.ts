import {
  Component,
  computed,
  type ElementRef,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { findPiece, findSecond, findTicks, findTimes, toPercent } from './chart-scale';
import { drawCurve } from './draw-curve';
import { formatWhole } from './format-number';
import {
  formatTime,
  isWholeFight,
  lastSecond,
  rangeBetween,
  type TimeRange,
  wholeFight,
} from './time-range';

/** In pixels. A pointer that moves less while it is pressed only clicks. */
const MIN_DRAG = 5;

/** In `buttons`, this bit is for the left button of a mouse, for a finger and for the tip of a pen. */
const MAIN_BUTTON = 1;

/**
 * Shows how much there was during a fight, such as the damage per second. The visitor can choose a part of
 * the fight, by dragging on the chart or with the slider under it.
 */
@Component({
  selector: 'app-time-chart',
  template: `
    <figure #figure tabindex="-1">
      <figcaption>
        <b>{{ label() }}</b>
        @if (isWhole()) {
          <span>Drag to choose a part of the fight</span>
        } @else {
          <span>
            {{ formatTime(range().from) }} to {{ formatTime(range().to) }}
            <button type="button" (click)="showWholeFight()">Show whole fight</button>
          </span>
        }
      </figcaption>
      <!-- In Safari, a drag that starts on the chart would select the text around it. -->
      <div
        #plot
        class="plot"
        role="img"
        [attr.aria-label]="summary()"
        (selectstart)="$event.preventDefault()"
        (pointerdown)="press($event)"
        (pointermove)="move($event)"
        (pointerleave)="leave($event)"
      >
        @for (tick of ticks(); track tick) {
          <div class="tick" [style.bottom.%]="(100 * tick) / top()">
            <span>{{ formatWhole(tick) }}</span>
          </div>
        }
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path class="area" [attr.d]="line() + 'V100H0Z'" />
          <path class="line" [attr.d]="line()" />
        </svg>
        <div class="outside" [style.right.%]="100 - toPercent(range().from)"></div>
        <div class="outside" [style.left.%]="toPercent(range().to)"></div>
        @if (reading(); as reading) {
          <div class="pointer" [style.left.%]="reading.x">
            <span class="dot" [style.top.%]="reading.y"></span>
          </div>
          <p [style.left.%]="reading.x" [style.translate]="-reading.x + '%'">
            <b>{{ formatWhole(reading.value) }}</b> at {{ formatTime(reading.time) }}
          </p>
        }
      </div>
      <div class="slider" role="group" aria-label="Part of the fight">
        <div
          class="part"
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
            (focus)="focus(end.key)"
            (blur)="focused.set(undefined)"
          />
        }
      </div>
      <div class="times" aria-hidden="true">
        @for (time of times(); track time) {
          <span [style.left.%]="toPercent(time)">{{ formatTime(time) }}</span>
        }
      </div>
    </figure>
  `,
  styles: `
    figure {
      margin: 0;
      padding: 1rem 1.25rem;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
    }
    figcaption {
      display: flex;
      flex-wrap: wrap;
      gap: 0 1rem;
      align-items: center;
      justify-content: space-between;
    }
    /* As high as the button, which comes during a drag. Otherwise, it would move the chart. */
    figcaption span {
      display: flex;
      flex-wrap: wrap;
      gap: 0 0.75rem;
      align-items: center;
      min-height: 2.375rem;
      color: var(--text-muted);
      font-variant-numeric: tabular-nums;
    }
    /* The room above is for what the pointer reads, so that it does not hide the chart. */
    .plot {
      position: relative;
      height: 11rem;
      margin: 2rem 0 0 3rem;
      cursor: crosshair;
      touch-action: pan-y;
      user-select: none;
    }
    .tick {
      position: absolute;
      right: 0;
      left: 0;
      border-top: 1px solid var(--border);
    }
    .tick span,
    .times span {
      position: absolute;
      color: var(--text-muted);
      font-size: 0.8125rem;
      font-variant-numeric: tabular-nums;
    }
    .tick span {
      right: calc(100% + 0.5rem);
      translate: 0 -50%;
    }
    svg {
      position: absolute;
      width: 100%;
      height: 100%;
    }
    .line {
      fill: none;
      stroke: var(--accent);
      stroke-linejoin: round;
      stroke-width: 2px;
      vector-effect: non-scaling-stroke;
    }
    .area {
      fill: var(--accent);
      opacity: 0.1;
    }
    .outside {
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      left: 0;
      background: color-mix(in srgb, var(--surface) 70%, transparent);
    }
    .pointer {
      position: absolute;
      top: 0;
      bottom: 0;
      border-left: 1px solid var(--text-muted);
    }
    .dot {
      position: absolute;
      left: -0.5px;
      box-sizing: border-box;
      width: 0.75rem;
      height: 0.75rem;
      border: 2px solid var(--surface);
      border-radius: 50%;
      background: var(--accent);
      translate: -50% -50%;
    }
    p {
      position: absolute;
      bottom: 100%;
      margin: 0;
      color: var(--text-muted);
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    p b {
      color: var(--text);
    }
    /* Lies on the bottom line of the chart. The ends stick out by half of their width. */
    .slider {
      position: relative;
      height: 1.5rem;
      margin: -0.75rem 0 0 3rem;
    }
    .part {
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
    .times {
      position: relative;
      height: 1.25rem;
      margin-left: 3rem;
    }
    .times span {
      translate: -50%;
    }
  `,
})
export class TimeChart {
  private readonly figure = viewChild.required<ElementRef<HTMLElement>>('figure');
  private readonly plot = viewChild.required<ElementRef<HTMLElement>>('plot');

  /** What the chart shows, such as the damage per second. */
  readonly label = input.required<string>();
  /** How much there was in each piece of the fight. All pieces have the same length. */
  readonly values = input.required<readonly number[]>();
  /** The duration of the fight, in milliseconds. */
  readonly duration = input.required<number>();
  readonly range = model.required<TimeRange>();

  protected readonly formatTime = formatTime;
  protected readonly formatWhole = formatWhole;
  protected readonly isWhole = computed(() => isWholeFight(this.range(), this.duration()));
  protected readonly ticks = computed(() => findTicks(this.values()));
  protected readonly top = computed(() => Math.max(...this.ticks()));
  protected readonly times = computed(() => findTimes(this.lastSecond()));
  private readonly lastSecond = computed(() => lastSecond(this.duration()));

  /** Each value with the time of the middle of its piece, and where both are in the chart, in percent. */
  private readonly points = computed(() =>
    this.values().map((value, index, { length }) => {
      const part = (index + 0.5) / length;
      const time = (part * this.duration()) / 1000;
      return { value, time, x: 100 * part, y: 100 - (100 * value) / this.top() };
    }),
  );

  /** Goes on to both sides of the chart, because the first and the last piece start and end there. */
  protected readonly line = computed(() => {
    const points = this.points();
    return `M0,${points[0]?.y.toFixed(2) ?? '100'}${drawCurve(points)}H100`;
  });

  /** For those who do not see the chart. The table tells them the rest. */
  protected readonly summary = computed(() => {
    const highest = Math.max(...this.values());
    const time = this.points().find(({ value }) => value === highest)?.time ?? 0;
    return `${this.label()}: highest at ${formatTime(time)}, with ${formatWhole(highest)}`;
  });

  /** Where the pointer is, in seconds after the pull. */
  private readonly pointed = signal<number | undefined>(undefined);

  /** The end of the slider that has the focus. It reads the chart as the pointer does. */
  protected readonly focused = signal<keyof TimeRange | undefined>(undefined);

  protected readonly reading = computed(() => {
    const end = this.focused();
    const time = this.pointed() ?? (end && this.range()[end]);
    const points = this.points();
    return time === undefined
      ? undefined
      : points[findPiece(time * 1000, this.duration(), points.length)];
  });

  /** The slider has two inputs, which meet in the middle of the range. So its ends never cross. */
  protected readonly ends = computed(() => {
    const { from, to } = this.range();
    const middle = (from + to) / 2;
    return [
      { key: 'from', label: 'Start', value: from, min: 0, max: Math.floor(middle) },
      { key: 'to', label: 'End', value: to, min: Math.ceil(middle), max: this.lastSecond() },
    ] as const;
  });

  /** The pointer that went down on the chart, and where. It does not leave the chart during a drag. */
  private pressed?: { pointerId: number; x: number; time: number; isDrag: boolean };

  protected toPercent(second: number): number {
    return toPercent(second, this.duration());
  }

  protected focus(end: keyof TimeRange): void {
    this.focused.set(end);
    this.forgetPointer();
  }

  protected moveEnd(end: keyof TimeRange, second: number): void {
    this.range.update((range) => ({ ...range, [end]: second }));
    this.forgetPointer();
  }

  protected showWholeFight(): void {
    this.range.set(wholeFight(this.duration()));
    // The button that has the focus disappears.
    this.figure().nativeElement.focus();
  }

  protected press(event: PointerEvent): void {
    const { button, pointerId, clientX: x } = event;
    const time = this.timeAt(event);
    this.pointed.set(time);
    if (button === 0) {
      this.pressed = { pointerId, x, time, isDrag: false };
      // The pointer can now leave the chart without ending the drag.
      this.plot().nativeElement.setPointerCapture(pointerId);
    }
  }

  protected move(event: PointerEvent): void {
    const { pressed } = this;
    const time = this.timeAt(event);
    this.pointed.set(time);
    if (pressed?.pointerId !== event.pointerId) {
      return;
    }
    if ((event.buttons & MAIN_BUTTON) === 0) {
      // It went up. No other event always tells: not if a menu opens, or if another button is down.
      this.pressed = undefined;
      return;
    }
    pressed.isDrag ||= Math.abs(event.clientX - pressed.x) >= MIN_DRAG;
    if (pressed.isDrag) {
      this.range.set(rangeBetween(pressed.time, time, this.duration()));
    }
  }

  protected leave({ pointerId, pointerType }: PointerEvent): void {
    // Not if the mouse leaves while a finger drags.
    if (this.pressed?.pointerId === pointerId) {
      this.pressed = undefined;
    }
    // A finger leaves as soon as it goes up. What it pointed at stays, to have time to read it.
    if (pointerType !== 'touch') {
      this.pointed.set(undefined);
    }
  }

  /** What a finger or a mouse pointed at no longer matters once the visitor uses the slider. */
  private forgetPointer(): void {
    this.pointed.set(undefined);
  }

  private timeAt(event: PointerEvent): number {
    return findSecond(event, this.plot().nativeElement, this.duration());
  }
}
