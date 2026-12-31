import {
  Component,
  computed,
  type ElementRef,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { UnitSign } from '../replay/unit-sign';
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

/** A line of the chart. */
export interface ChartLine {
  id: string;
  /** Missing if the chart only has a single line, which its label explains. */
  name?: string;
  /** As CSS has it. Missing for the usual one. */
  color?: string;
  /** How much there was in each piece of the fight. All pieces have the same length, in every line. */
  values: readonly number[];
}

/** The death of a player. */
export interface ChartDeath {
  /** In milliseconds after the pull. */
  time: number;
  name: string;
}

/** With more of them, nobody would listen to all of these names. */
const MAX_NAMES = 10;

/** In a wipe, many can die at once. All of their names would hide what is above the chart. */
const MAX_NAMES_AT_POINTER = 3;

const NAME_LIST = new Intl.ListFormat('en-GB');

/** In pixels. A pointer that moves less while it is pressed only clicks. */
const MIN_DRAG = 5;

/** In `buttons`, this bit is for the left button of a mouse, for a finger and for the tip of a pen. */
const MAIN_BUTTON = 1;

/**
 * Shows how much there was during a fight, such as the damage per second. It can compare several players,
 * with a line for each. Their colors are not easy to tell apart for everybody, so a name also highlights its
 * line. A sign marks each death. The visitor can choose a part of the fight, by dragging on the chart or with the slider under it.
 */
@Component({
  selector: 'app-time-chart',
  imports: [UnitSign],
  template: `
    <figure #figure class="glass" tabindex="-1">
      <figcaption>
        <b>{{ label() }}</b>
        @if (deaths().length > 0) {
          <small>
            <app-unit-sign [isDead]="true" color="var(--loss)" />
            {{ deaths().length === 1 ? '1 death' : deaths().length + ' deaths' }}
          </small>
        }
        @if (isWhole()) {
          <span>Drag to choose a part of the fight</span>
        } @else {
          <span>
            {{ formatTime(range().from) }} to {{ formatTime(range().to) }}
            <button type="button" (click)="showWholeFight()">Show whole fight</button>
          </span>
        }
      </figcaption>
      @if (isComparison()) {
        <ul>
          @for (line of drawnLines(); track line.id) {
            <li>
              <button
                type="button"
                [attr.aria-pressed]="line.id === pressedLine()"
                (click)="pressLine(line.id)"
                (pointerenter)="pointAtLine(line.id, $event)"
                (pointerleave)="pointedLine.set(undefined)"
              >
                <span class="key" [style.background]="line.color"></span>
                {{ line.name }}
              </button>
              <b>{{ reading()?.values?.[$index] }}</b>
            </li>
          }
        </ul>
      }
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
        <svg class="drawing" viewBox="0 0 100 100" preserveAspectRatio="none">
          <linearGradient id="chart-area" x2="0" y2="1">
            <stop />
            <stop offset="1" />
          </linearGradient>
          @for (line of drawnLines(); track line.id) {
            @if (!isComparison()) {
              <path class="area" [attr.d]="line.path + 'V100H0Z'" />
            }
            <path
              class="line"
              [class.faded]="isFaded(line.id)"
              [attr.d]="line.path"
              [style.stroke]="line.color"
            />
          }
        </svg>
        @for (death of deaths(); track $index) {
          <div class="death" [style.left.%]="(100 * death.time) / duration()">
            <app-unit-sign [isDead]="true" color="var(--loss)" />
          </div>
        }
        <div class="outside" [style.right.%]="100 - toPercent(range().from)"></div>
        <div class="outside" [style.left.%]="toPercent(range().to)"></div>
        @if (reading(); as reading) {
          <div class="pointer" [style.left.%]="reading.x">
            @for (line of drawnLines(); track line.id) {
              <span
                class="dot"
                [class.faded]="isFaded(line.id)"
                [style.top.%]="line.points[reading.piece]?.y"
                [style.background]="line.color"
              ></span>
            }
          </div>
          <p [style.left.%]="reading.x" [style.translate]="-reading.x + '%'">
            @if (!isComparison()) {
              <b>{{ reading.values[0] }}</b>
            }
            at {{ formatTime(reading.time) }}
            @if (reading.deaths) {
              · {{ reading.deaths }}
            }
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
    }
    figcaption {
      display: flex;
      flex-wrap: wrap;
      gap: 0 1rem;
      align-items: center;
      justify-content: space-between;
    }
    small {
      display: flex;
      gap: 0.375rem;
      align-items: center;
      margin-right: auto;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    app-unit-sign {
      flex: none;
      width: 0.625rem;
      height: 0.625rem;
    }
    /* The sign is at the top, where the lines of the chart rarely are. */
    .death {
      position: absolute;
      top: 0;
      bottom: 0;
      border-left: 1px dashed var(--loss);
    }
    .death app-unit-sign {
      position: absolute;
      top: 0;
      left: -0.5px;
      translate: -50%;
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
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1.5rem;
      margin: 0.5rem 0 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }
    /* Has room for a number, so that the names do not move when the pointer reads the chart. */
    li b {
      min-width: 3.5rem;
      font-variant-numeric: tabular-nums;
    }
    li button {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      padding: 0.125rem 0.5rem;
      border-color: transparent;
      background: none;
    }
    li button:hover {
      background: var(--hover);
    }
    li button[aria-pressed='true'] {
      border-color: var(--text-muted);
    }
    .key {
      flex: none;
      width: 1.25rem;
      height: 0.25rem;
      border-radius: 0.125rem;
      /* The high contrast mode of Windows would remove the color. */
      forced-color-adjust: none;
    }
    .faded {
      opacity: 0.2;
    }
    .drawing {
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
    /* It fades towards the bottom, like light in glass. */
    .area {
      fill: url(#chart-area);
    }
    stop {
      stop-color: var(--accent);
      stop-opacity: 0.32;
    }
    stop + stop {
      stop-opacity: 0.03;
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
    /* On a phone, it can need a second line for who died. */
    p {
      position: absolute;
      bottom: 100%;
      box-sizing: border-box;
      width: max-content;
      max-width: 100%;
      margin: 0 0 0.125rem;
      padding-inline: 0.5rem;
      border-radius: 0.5rem;
      background: var(--surface);
      color: var(--text-muted);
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
  /** One line, or one with a name for each player that the chart compares. */
  readonly lines = input.required<readonly ChartLine[]>();
  /** The duration of the fight, in milliseconds. */
  readonly duration = input.required<number>();
  readonly range = model.required<TimeRange>();
  /** In the order of the fight. */
  readonly deaths = input<readonly ChartDeath[]>([]);

  protected readonly formatTime = formatTime;
  protected readonly formatWhole = formatWhole;
  protected readonly isWhole = computed(() => isWholeFight(this.range(), this.duration()));
  protected readonly ticks = computed(() =>
    findTicks(this.lines().flatMap(({ values }) => values)),
  );
  protected readonly top = computed(() => Math.max(...this.ticks()));
  protected readonly times = computed(() => findTimes(this.lastSecond()));
  private readonly lastSecond = computed(() => lastSecond(this.duration()));

  protected readonly isComparison = computed(() =>
    this.lines().some(({ name }) => name !== undefined),
  );
  /** The line that the visitor highlights: the name under the pointer, or else the one that was pressed. */
  protected readonly pointedLine = signal<string | undefined>(undefined);
  protected readonly pressedLine = signal<string | undefined>(undefined);
  /** Missing if the chart shows all lines alike, also after the highlighted one went away. */
  private readonly highlighted = computed(() => {
    const id = this.pointedLine() ?? this.pressedLine();
    return this.lines().find((line) => line.id === id)?.id;
  });
  protected readonly drawnLines = computed(() =>
    this.lines().map((line) => {
      const points = this.placeValues(line.values);
      // Goes on to both sides of the chart, because the first and the last piece start and end there.
      const path = `M0,${points[0]?.y.toFixed(2) ?? '100'}${drawCurve(points)}H100`;
      return { ...line, points, path };
    }),
  );

  /** For those who do not see the chart. The table tells them the rest. */
  protected readonly summary = computed(() => {
    const highest = this.drawnLines().map(({ name, points }) => {
      const value = Math.max(...points.map((point) => point.value));
      const time = points.find((point) => point.value === value)?.time ?? 0;
      const text = `highest at ${formatTime(time)}, with ${formatWhole(value)}`;
      return name === undefined ? text : `${name} ${text}`;
    });
    return `${this.label()}: ${highest.join('; ')}${this.listDeaths()}`;
  });

  /** Where the pointer is, in seconds after the pull. */
  private readonly pointed = signal<number | undefined>(undefined);

  /** The end of the slider that has the focus. It reads the chart as the pointer does. */
  protected readonly focused = signal<keyof TimeRange | undefined>(undefined);

  protected readonly reading = computed(() => {
    const end = this.focused();
    const time = this.pointed() ?? (end && this.range()[end]);
    const lines = this.drawnLines();
    const pieces = lines[0]?.points.length ?? 0;
    if (time === undefined || pieces === 0) {
      return undefined;
    }
    const piece = findPiece(time * 1000, this.duration(), pieces);
    return {
      piece,
      ...this.placePiece(piece, pieces),
      values: lines.map(({ values }) => formatWhole(values[piece] ?? 0)),
      deaths: this.nameDeaths(piece, pieces),
    };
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

  /** Each value with the time of the middle of its piece, and where both are in the chart, in percent. */
  private placeValues(values: readonly number[]) {
    return values.map((value, index, { length }) => ({
      ...this.placePiece(index, length),
      value,
      y: 100 - (100 * value) / this.top(),
    }));
  }

  /** The middle of a piece: its time in seconds after the pull, and where it is, in percent. */
  private placePiece(index: number, pieces: number) {
    const part = (index + 0.5) / pieces;
    return { time: (part * this.duration()) / 1000, x: 100 * part };
  }

  /** Who died in a piece of the fight, such as `Ilvara and Morthan died`. Empty if nobody did. */
  private nameDeaths(piece: number, pieces: number): string {
    const names = this.deaths()
      .filter(({ time }) => findPiece(time, this.duration(), pieces) === piece)
      .map(({ name }) => name);
    const rest = names.length - MAX_NAMES_AT_POINTER;
    const parts = names.slice(0, MAX_NAMES_AT_POINTER);
    if (rest > 0) {
      parts.push(`${formatWhole(rest)} more`);
    }
    return parts.length > 0 ? `${NAME_LIST.format(parts)} died` : '';
  }

  /** Such as `. Deaths: Ilvara at 0:32, Morthan at 1:05`. Empty if nobody died. */
  private listDeaths(): string {
    const names = this.deaths().map(({ name, time }) => `${name} at ${formatTime(time / 1000)}`);
    const rest = names.length - MAX_NAMES;
    const more = rest > 0 ? ` and ${formatWhole(rest)} more` : '';
    return names.length > 0 ? `. Deaths: ${names.slice(0, MAX_NAMES).join(', ')}${more}` : '';
  }

  protected isFaded(id: string): boolean {
    const highlighted = this.highlighted();
    return highlighted !== undefined && highlighted !== id;
  }

  /** Highlights a line until the visitor presses its name again. */
  protected pressLine(id: string): void {
    this.pressedLine.update((pressed) => (pressed === id ? undefined : id));
  }

  /** A finger only presses. It would highlight the line even after the second press. */
  protected pointAtLine(id: string, { pointerType }: PointerEvent): void {
    if (pointerType !== 'touch') {
      this.pointedLine.set(id);
    }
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
