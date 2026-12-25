import {
  Component,
  computed,
  type ElementRef,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { type Counts, findSecond, type Period, toPercent } from './chart-scale';
import { formatWhole } from './format-number';
import { formatTime, type TimeRange } from './time-range';

/** When something was there during a fight, such as a buff. */
export interface Timeline extends Counts {
  /** The duration of the fight, in milliseconds. */
  duration: number;
  /** The part of the fight that the visitor chose. */
  range: TimeRange;
}

/** In percent of the height. A single one is still easy to see where there can be many. */
const MIN_HEIGHT = 30;

/** With more of them, nobody would listen to all of these times. */
const MAX_TIMES = 10;

/**
 * Shows a timeline on a single line, right under the same times of a `TimeChart`. It is higher where there
 * were more. The visitor reads it with a pointer, or with the keyboard as a slider.
 */
@Component({
  selector: 'app-time-strip',
  template: `
    @let range = timeline().range;
    <div
      #strip
      (pointerdown)="point($event)"
      (pointermove)="point($event)"
      (pointerleave)="leave($event)"
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path [attr.d]="shape()" [style.fill]="color()" />
      </svg>
      <span class="outside" [style.right.%]="100 - toPercent(range.from)"></span>
      <span class="outside" [style.left.%]="toPercent(range.to)"></span>
      @if (second() !== undefined) {
        <span class="pointer" [style.left.%]="place()"></span>
      }
      @if (reading(); as reading) {
        <p aria-hidden="true" [style.left.%]="place()" [style.translate]="-place() + '%'">
          <b>{{ reading.count }}</b> {{ reading.text }}
        </p>
      }
      <input
        #input
        type="range"
        step="any"
        [attr.aria-label]="name() + ': ' + summary()"
        [attr.aria-valuetext]="valueText()"
        [tabIndex]="isTabStop() ? 0 : -1"
        [max]="duration() / 1000"
        [value]="value()"
        (focus)="focused.emit(value())"
        (blur)="focused.emit(undefined)"
        (input)="goTo(input.valueAsNumber)"
        (keydown.arrowLeft)="goToPeriod(-1, $event)"
        (keydown.arrowRight)="goToPeriod(1, $event)"
        (keydown.arrowUp)="goToStrip(-1, $event)"
        (keydown.arrowDown)="goToStrip(1, $event)"
      />
    </div>
  `,
  styles: `
    /* The sides are those of the chart: its border, its padding and the room for its scale. */
    :host {
      display: block;
      padding: 0 1.25rem 0 4.25rem;
    }
    div {
      position: relative;
      height: 0.625rem;
      border-bottom: 1px solid var(--border);
      cursor: crosshair;
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    path {
      fill: var(--accent);
    }
    .outside {
      position: absolute;
      inset: 0;
      background: color-mix(in srgb, var(--surface) 70%, transparent);
    }
    .pointer {
      position: absolute;
      inset-block: -0.125rem;
      border-left: 1px solid var(--text-muted);
    }
    /* Fills the gap to the next row, and hides the line between them. */
    p {
      position: absolute;
      top: calc(100% + 1px);
      margin: 0;
      padding-inline: 0.25rem;
      background: var(--surface);
      color: var(--text-muted);
      font-size: 0.75rem;
      font-variant-numeric: tabular-nums;
      line-height: 1.25;
      white-space: nowrap;
    }
    p b {
      color: var(--text);
    }
    /*
     * Only for the keyboard and for screen readers. The strip shows its value and its focus. The margin
     * keeps the name above and the reading below in sight when the page scrolls to it.
     */
    input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      pointer-events: none;
      scroll-margin-block: 4.5rem 2rem;
    }
    div:has(:focus-visible) {
      outline: 2px solid var(--link);
    }
    div:has(:focus-visible) p {
      top: calc(100% + 3px);
    }
  `,
})
export class TimeStrip {
  private readonly strip = viewChild.required<ElementRef<HTMLElement>>('strip');
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input');

  /** What the timeline is about, for those who do not see it. */
  readonly name = input.required<string>();
  readonly timeline = input.required<Timeline>();
  /** As CSS has it. */
  readonly color = input<string>();
  /** The second of the fight that the visitor reads, on this strip or on another one of the table. */
  readonly second = input<number>();
  /** Whether the visitor reads this strip, which then tells what was there. */
  readonly isRead = input(false);
  /** Whether the Tab key goes to this strip. The arrow keys also go to the others. */
  readonly isTabStop = input(true);

  /** The second at which the pointer is now, or nothing when it leaves. */
  readonly pointed = output<number | undefined>();
  /** The second at which the keyboard is now, or nothing when the focus leaves. */
  readonly focused = output<number | undefined>();
  /** The visitor goes on to the strip above with -1, or to the one below with 1. */
  readonly moved = output<number>();

  private readonly periods = computed(() => this.timeline().periods);
  protected readonly duration = computed(() => this.timeline().duration);

  protected readonly shape = computed(() => {
    const highest = Math.max(...this.periods().map(({ count }) => count));
    const steps = this.periods().map(({ to, count }) => {
      const height = count > 0 ? MIN_HEIGHT + ((100 - MIN_HEIGHT) * count) / highest : 0;
      return `V${(100 - height).toFixed(1)}H${((100 * to) / this.duration()).toFixed(3)}`;
    });
    return `M0,100${steps.join('')}V100Z`;
  });

  /** Such as `0:00 to 0:32, 1:10 to 1:25 and 2 more times`. */
  protected readonly summary = computed(() => {
    const times: Period[] = [];
    for (const period of this.periods().filter(({ count }) => count > 0)) {
      const last = times.at(-1);
      if (last?.to === period.from) {
        last.to = period.to;
      } else {
        times.push({ ...period });
      }
    }
    const names = times.slice(0, MAX_TIMES).map(formatPeriod).join(', ');
    const rest = times.length - MAX_TIMES;
    const others = rest === 1 ? '1 more time' : `${formatWhole(rest)} more times`;
    return rest > 0 ? `${names} and ${others}` : names;
  });

  /** Where the second is that the visitor reads, in percent. */
  protected readonly place = computed(() => (100_000 * (this.second() ?? 0)) / this.duration());

  protected readonly reading = computed(() =>
    this.isRead() ? this.describe(this.second() ?? 0) : undefined,
  );

  /** The second of the keyboard, which starts with the part of the fight that the visitor chose. */
  protected readonly value = linkedSignal(() => this.timeline().range.from);
  protected readonly valueText = computed(() => {
    const reading = this.describe(this.value());
    return reading && `${reading.count} ${reading.text}`;
  });

  /** Lets the visitor go on with the keyboard on this strip, at a second of the fight. */
  focus(second: number): void {
    this.value.set(second);
    this.input().nativeElement.focus();
  }

  protected toPercent(second: number): number {
    return toPercent(second, this.duration());
  }

  protected goTo(second: number): void {
    this.value.set(second);
    this.focused.emit(second);
  }

  /** Goes to the start of the period before or after this one. */
  protected goToPeriod(step: number, event: Event): void {
    event.preventDefault();
    const period = this.periods()[this.findPosition(this.value()) + step];
    if (period) {
      this.goTo(period.from / 1000);
    }
  }

  protected goToStrip(step: number, event: Event): void {
    event.preventDefault();
    this.moved.emit(step);
  }

  protected point(event: PointerEvent): void {
    this.pointed.emit(findSecond(event, this.strip().nativeElement, this.duration()));
  }

  /** A finger leaves as soon as it goes up. What it pointed at stays, to have time to read it. */
  protected leave({ pointerType }: PointerEvent): void {
    if (pointerType !== 'touch') {
      this.pointed.emit(undefined);
    }
  }

  /** Such as `3 active from 0:32 to 1:10`. */
  private describe(second: number): { count: string; text: string } | undefined {
    const period = this.periods()[this.findPosition(second)];
    return (
      period && {
        count: formatWhole(period.count),
        text: `${this.nameUnit(period)} from ${formatPeriod(period)}`,
      }
    );
  }

  /** Finds the period that has a second of the fight. The last one also has the very end. */
  private findPosition(second: number): number {
    const time = Math.round(1000 * second);
    const position = this.periods().findIndex(({ to }) => time < to);
    return position < 0 ? this.periods().length - 1 : position;
  }

  private nameUnit({ count }: Period): string {
    return this.timeline().unit === 'stacks' && count === 1 ? 'stack' : this.timeline().unit;
  }
}

function formatPeriod({ from, to }: Period): string {
  return `${formatTime(from / 1000)} to ${formatTime(to / 1000)}`;
}
