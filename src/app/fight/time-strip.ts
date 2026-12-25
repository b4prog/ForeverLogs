import { Component, computed, type ElementRef, input, output, viewChild } from '@angular/core';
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
 * were more.
 */
@Component({
  selector: 'app-time-strip',
  template: `
    @let range = timeline().range;
    <div
      #strip
      role="img"
      [attr.aria-label]="name() + ': ' + summary()"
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
        <p [style.left.%]="place()" [style.translate]="-place() + '%'">
          <b>{{ reading.count }}</b> {{ reading.text }}
        </p>
      }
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
  `,
})
export class TimeStrip {
  private readonly strip = viewChild.required<ElementRef<HTMLElement>>('strip');

  /** What the timeline is about, for those who do not see it. */
  readonly name = input.required<string>();
  readonly timeline = input.required<Timeline>();
  /** As CSS has it. */
  readonly color = input<string>();
  /** The second of the fight at which a pointer is, on this strip or on another one of the table. */
  readonly second = input<number>();
  /** Whether the pointer is on this strip, which then tells what was there. */
  readonly isPointed = input(false);

  /** The second at which the pointer is now, or nothing when it leaves. */
  readonly pointed = output<number | undefined>();

  private readonly periods = computed(() => this.timeline().periods);
  private readonly duration = computed(() => this.timeline().duration);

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

  /** Where the pointer is, in percent. */
  protected readonly place = computed(() => (100_000 * (this.second() ?? 0)) / this.duration());

  /** Such as `3 active from 0:32 to 1:10`. The last period also has the very end. */
  protected readonly reading = computed(() => {
    const [time, periods] = [1000 * (this.second() ?? 0), this.periods()];
    const period = this.isPointed() && (periods.find(({ to }) => time < to) ?? periods.at(-1));
    return period
      ? {
          count: formatWhole(period.count),
          text: `${this.nameUnit(period)} from ${formatPeriod(period)}`,
        }
      : undefined;
  });

  protected toPercent(second: number): number {
    return toPercent(second, this.duration());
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

  private nameUnit({ count }: Period): string {
    return this.timeline().unit === 'stacks' && count === 1 ? 'stack' : this.timeline().unit;
  }
}

function formatPeriod({ from, to }: Period): string {
  return `${formatTime(from / 1000)} to ${formatTime(to / 1000)}`;
}
