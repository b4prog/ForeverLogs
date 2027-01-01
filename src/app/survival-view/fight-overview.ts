import { Component, computed, type ElementRef, input, model, viewChild } from '@angular/core';
import { countPerSecond } from '../fight/chart-scale';
import { RangeSlider } from '../fight/range-slider';
import { formatTime, limitsOf, type TimeRange } from '../fight/time-range';
import type { Period } from '../player-analysis/period';
import { UnitSign } from '../replay/unit-sign';
import type { Impact } from '../survival-analysis/find-impacts';
import { DragRange } from './drag-range';

/**
 * Shows the whole fight in a few lines: how hard the player was hit, each death, and which part of it the timeline
 * shows. The visitor can choose another part, by dragging or with the slider.
 */
@Component({
  selector: 'app-fight-overview',
  imports: [RangeSlider, UnitSign],
  template: `
    <div
      #plot
      class="plot"
      role="img"
      [attr.aria-label]="summary()"
      (selectstart)="$event.preventDefault()"
      (pointerdown)="drag.press($event, timeOf($event), plot)"
      (pointermove)="drag.move($event, timeOf($event))"
      (pointerup)="choose()"
      (pointercancel)="drag.stop()"
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path [attr.d]="path()" />
      </svg>
      @for (period of dead(); track period.from) {
        <span
          class="dead"
          [style.left.%]="toPercent(period.from)"
          [style.right.%]="100 - toPercent(period.to)"
        ></span>
        <span class="death" [style.left.%]="toPercent(period.from)">
          <app-unit-sign [isDead]="true" color="var(--loss)" />
        </span>
      }
      <span class="outside" [style.right.%]="100 - toPercent(shown().from)"></span>
      <span class="outside" [style.left.%]="toPercent(shown().to)"></span>
    </div>
    <app-range-slider [duration]="duration()" [(range)]="range" />
  `,
  styles: `
    .plot {
      position: relative;
      height: 2rem;
      border-bottom: 1px solid var(--border);
      cursor: crosshair;
      touch-action: pan-y;
      user-select: none;
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
      color: var(--loss);
    }
    path {
      fill: color-mix(in srgb, currentColor 70%, transparent);
    }
    span {
      position: absolute;
      inset-block: 0;
    }
    .dead {
      background: color-mix(in srgb, var(--text) 22%, transparent);
    }
    .death {
      border-left: 2px solid var(--loss);
    }
    app-unit-sign {
      position: absolute;
      top: 0;
      left: -1px;
      width: 0.75rem;
      height: 0.75rem;
      translate: -50% -35%;
    }
    .outside {
      right: 0;
      left: 0;
      background: color-mix(in srgb, var(--surface) 62%, transparent);
    }
    /* Lies on the bottom line of the plot. */
    app-range-slider {
      margin-top: -0.75rem;
    }
  `,
})
export class FightOverview {
  private readonly plot = viewChild.required<ElementRef<HTMLElement>>('plot');

  readonly impacts = input.required<readonly Impact[]>();
  /** When the player was dead. Each of these times starts with a death. */
  readonly dead = input.required<readonly Period[]>();
  /** The duration of the fight, in milliseconds. */
  readonly duration = input.required<number>();
  readonly range = model.required<TimeRange>();

  protected readonly drag = new DragRange();

  /** What the timeline shows, or what it would show after the drag. In milliseconds. */
  protected readonly shown = computed(() => {
    const { start: from, end: to } = limitsOf(this.range(), this.duration());
    return this.drag.drag() ?? { from, to };
  });
  protected readonly path = computed(() => {
    const values = countPerSecond(this.impacts(), this.duration());
    const highest = Math.max(1, ...values);
    const steps = values.map((value, index) => {
      const height = (100 * (1 - value / highest)).toFixed(1);
      return `V${height}H${((100 * (index + 1)) / values.length).toFixed(2)}`;
    });
    return `M0,100${steps.join('')}V100Z`;
  });
  protected readonly summary = computed(() => {
    const deaths = this.dead().map(({ from }) => formatTime(from / 1000));
    const range = `${formatTime(this.range().from)} to ${formatTime(this.range().to)}`;
    const text = deaths.length > 0 ? `Deaths at ${deaths.join(', ')}` : 'No death';
    return `Whole fight. ${text}. The timeline shows ${range}`;
  });

  protected toPercent(time: number): number {
    return (100 * time) / this.duration();
  }

  protected timeOf({ clientX }: PointerEvent): number {
    const { left, width } = this.plot().nativeElement.getBoundingClientRect();
    return Math.min(Math.max((clientX - left) / width, 0), 1) * this.duration();
  }

  protected choose(): void {
    const range = this.drag.release(this.duration());
    if (range) {
      this.range.set(range);
    }
  }
}
