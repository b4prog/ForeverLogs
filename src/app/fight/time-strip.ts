import {
  Component,
  computed,
  type ElementRef,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { SpellIcon } from '../spell-icon/spell-icon';
import { findSecond, toPercent } from './chart-scale';
import type { TimeRange } from './time-range';
import type { Timeline } from './timeline';

/**
 * Shows a timeline on a single line, right under the same times of a `TimeChart`. The visitor reads it with
 * a pointer, or with the keyboard as a slider.
 */
@Component({
  selector: 'app-time-strip',
  imports: [SpellIcon],
  template: `
    <div (pointerdown)="point($event)" (pointermove)="point($event)" (pointerleave)="leave($event)">
      <div #strip class="strip">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          [style.color]="color()"
        >
          @for (shape of timeline().shapes; track shape.kind) {
            <path [attr.class]="shape.kind" [attr.d]="shape.path" />
          }
        </svg>
        @if (range(); as range) {
          <span class="outside" [style.right.%]="100 - toPercent(range.from)"></span>
          <span class="outside" [style.left.%]="toPercent(range.to)"></span>
        }
        @if (second() !== undefined) {
          <span class="pointer" [style.left.%]="toPlace(second() ?? 0)"></span>
        }
        <input
          #input
          type="range"
          step="any"
          [attr.aria-label]="name() + ': ' + timeline().summary"
          [attr.aria-valuetext]="valueText()"
          [tabIndex]="isTabStop() ? 0 : -1"
          [max]="timeline().duration / 1000"
          [value]="value()"
          (focus)="focused.emit(value())"
          (blur)="focused.emit(undefined)"
          (input)="goTo(input.valueAsNumber)"
          (keydown.arrowLeft)="goOn(-1, $event)"
          (keydown.arrowRight)="goOn(1, $event)"
          (keydown.arrowUp)="goToStrip(-1, $event)"
          (keydown.arrowDown)="goToStrip(1, $event)"
        />
      </div>
      @if (reading(); as reading) {
        @let place = toPlace(reading.second);
        <p aria-hidden="true" [style.left.%]="place" [style.translate]="-place + '%'">
          <b>{{ reading.title }}</b>
          @if (reading.spellId !== undefined) {
            &ngsp;<app-spell-icon [spellId]="reading.spellId" />
          }
          {{ reading.text }}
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
      cursor: crosshair;
    }
    .strip {
      position: relative;
      height: 0.625rem;
      border-bottom: 1px solid var(--border);
    }
    /* A line at the pull or at the end sticks out by half of its width. */
    svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
      color: var(--accent);
    }
    path {
      fill: currentColor;
    }
    .shade {
      opacity: 0.4;
    }
    .line,
    .undone {
      stroke: currentColor;
      stroke-width: 2px;
      vector-effect: non-scaling-stroke;
    }
    /* What was not as it should be only has another color if what is around the strip sets one. */
    .gap,
    .undone {
      color: var(--lost, inherit);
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
    /*
     * Fills the gap to the next row, and hides the line between them. If it needs more than one line, the
     * next row moves down. It would be out of reach for a finger if the text was on top of it.
     */
    p {
      position: relative;
      box-sizing: border-box;
      width: max-content;
      max-width: 100%;
      margin-block: 0 calc(-1 * var(--line));
      padding-inline: 0.375rem;
      border-radius: 0.25rem;
      background: var(--surface);
      color: var(--text-muted);
      font-size: 0.75rem;
      font-variant-numeric: tabular-nums;
      line-height: var(--line);
      white-space: normal;
      --line: 0.9375rem;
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
    .strip:has(:focus-visible) {
      outline: 2px solid var(--link);
    }
    .strip:has(:focus-visible) + p {
      top: 2px;
    }
  `,
})
export class TimeStrip {
  private readonly strip = viewChild.required<ElementRef<HTMLElement>>('strip');
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input');

  /** What the timeline is about, for those who do not see it. */
  readonly name = input.required<string>();
  readonly timeline = input.required<Timeline>();
  /** The part of the fight that the visitor chose. Missing for the whole fight. */
  readonly range = input<TimeRange>();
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

  protected readonly reading = computed(() =>
    this.isRead() ? this.timeline().read(this.second() ?? 0) : undefined,
  );

  /** The second of the keyboard, which starts with the part of the fight that the visitor chose. */
  protected readonly value = linkedSignal(() => this.range()?.from ?? 0);
  protected readonly valueText = computed(() => {
    const reading = this.timeline().read(this.value());
    return reading && `${reading.title} ${reading.text}`;
  });

  /** Lets the visitor go on with the keyboard on this strip, at a second of the fight. */
  focus(second: number): void {
    this.value.set(second);
    this.input().nativeElement.focus();
  }

  /** Where a whole second of the chosen part of the fight is, in percent. */
  protected toPercent(second: number): number {
    return toPercent(second, this.timeline().duration);
  }

  /** Where any time is, in percent. */
  protected toPlace(second: number): number {
    return (100_000 * second) / this.timeline().duration;
  }

  protected goTo(second: number): void {
    this.value.set(second);
    this.focused.emit(second);
  }

  /** Goes to what comes before or after this second. */
  protected goOn(step: -1 | 1, event: Event): void {
    event.preventDefault();
    const second = this.timeline().goOn(this.value(), step);
    if (second !== undefined) {
      this.goTo(second);
    }
  }

  protected goToStrip(step: number, event: Event): void {
    event.preventDefault();
    this.moved.emit(step);
  }

  protected point(event: PointerEvent): void {
    this.pointed.emit(findSecond(event, this.strip().nativeElement, this.timeline().duration));
  }

  /** A finger leaves as soon as it goes up. What it pointed at stays, to have time to read it. */
  protected leave({ pointerType }: PointerEvent): void {
    if (pointerType !== 'touch') {
      this.pointed.emit(undefined);
    }
  }
}
