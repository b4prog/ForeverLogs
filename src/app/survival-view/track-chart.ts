import { Component, computed, input } from '@angular/core';
import { formatWhole } from '../fight/format-number';
import type { Chart } from './list-charts';
import { ReadingLabel } from './reading-label';
import { type TimeWindow, viewBoxOf } from './time-window';

/** A line, an area or some bars of a chart: see `draw-tracks.ts` for its path. */
export interface ChartShape {
  /** What gives the shape its look in `styles` of `TrackChart`. */
  kind:
    | 'area'
    | 'line'
    | 'estimate'
    | 'low'
    | 'maximum'
    | 'shield'
    | 'damage'
    | 'absorbed'
    | 'avoided'
    | 'pressure'
    | 'own'
    | 'other'
    | 'over';
  path: string;
  /** Whether something else stands out. */
  isFaded?: boolean;
}

/** What the shapes of a chart stand for. */
export interface ChartKey {
  kind: ChartShape['kind'];
  name: string;
}

/** Shows numbers at each time of the fight, such as the health of a player. */
@Component({
  selector: 'app-track-chart',
  imports: [ReadingLabel],
  template: `
    @let chart = this.chart();
    <div class="name">
      <b>{{ chart.name }}</b>
      @for (key of chart.keys; track key.kind) {
        <span class="key"><span [class]="key.kind"></span>{{ key.name }}</span>
      }
    </div>
    <div class="plot" role="img" [attr.aria-label]="chart.name + ': ' + chart.summary">
      @for (tick of chart.ticks; track tick) {
        <span class="tick" [style.bottom.%]="(100 * tick) / chart.top">
          <span>{{ nameTick(tick) }}</span>
        </span>
      }
      <svg [attr.viewBox]="viewBox()" preserveAspectRatio="none" aria-hidden="true">
        @for (shape of chart.shapes; track $index) {
          <path [attr.class]="shape.kind" [class.faded]="shape.isFaded" [attr.d]="shape.path" />
        }
      </svg>
      <app-reading-label
        [read]="chart.read"
        [window]="window()"
        [time]="time()"
        [reach]="reach()"
      />
    </div>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: var(--track-columns);
      gap: 0 0.625rem;
      padding-block: 0.625rem 0.5rem;
      font-size: 0.8125rem;
    }
    /* The right side has room for the numbers of the scale. */
    .name {
      display: grid;
      align-content: start;
      padding-right: 3rem;
      line-height: 1.35;
    }
    .key {
      display: flex;
      gap: 0.375rem;
      align-items: center;
      color: var(--text-muted);
      font-size: 0.75rem;
    }
    .key span {
      flex: none;
      width: 0.75rem;
      height: 0.1875rem;
      border-radius: 0.125rem;
      background: currentColor;
      /* The high contrast mode of Windows would remove the color. */
      forced-color-adjust: none;
    }
    .plot {
      position: relative;
      height: 4.5rem;
    }
    .tick {
      position: absolute;
      right: 0;
      left: 0;
      border-top: 1px solid var(--border);
    }
    .tick span {
      position: absolute;
      right: calc(100% + 0.5rem);
      color: var(--text-muted);
      font-size: 0.75rem;
      font-variant-numeric: tabular-nums;
      translate: 0 -50%;
    }
    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    path {
      fill: none;
      stroke: currentColor;
      stroke-linejoin: round;
      stroke-width: 2px;
      vector-effect: non-scaling-stroke;
    }
    .faded {
      opacity: 0.25;
    }
    .line,
    .own {
      color: var(--gain);
    }
    .damage,
    .low {
      color: var(--loss);
    }
    .absorbed,
    .shield,
    .other {
      color: var(--link);
    }
    .avoided,
    .maximum,
    .over {
      color: var(--text-muted);
    }
    .maximum {
      stroke-width: 1px;
    }
    /* The health changed in this time, and the log does not tell when. */
    .estimate {
      color: color-mix(in srgb, var(--gain) 75%, transparent);
      stroke-width: 1px;
    }
    .pressure {
      color: var(--accent);
    }
    /* The line of the health is the edge of this area, which can be lighter than what has no line. */
    path.area {
      color: var(--gain);
      fill: color-mix(in srgb, currentColor 20%, transparent);
      stroke: none;
    }
    path:is(.low, .shield) {
      fill: color-mix(in srgb, currentColor 70%, transparent);
      stroke: none;
    }
    app-reading-label {
      top: 0;
    }
    /* Without room for a column of names, the name is above the chart and the scale is in it. */
    @media (max-width: 48rem) {
      :host {
        grid-template-columns: minmax(0, 1fr);
      }
      .name {
        display: flex;
        position: relative;
        /* On top of the lines of the deaths, which go through it here. */
        z-index: 2;
        flex-wrap: wrap;
        gap: 0 0.75rem;
        padding: 0 0 0.375rem;
      }
      /* So that the highest number does not touch the name. */
      .plot {
        margin-top: 0.75rem;
      }
      .tick span {
        z-index: 1;
        right: auto;
        left: 0;
        padding-right: 0.25rem;
        background: color-mix(in srgb, var(--surface) 75%, transparent);
        line-height: 1.2;
        translate: 0 -100%;
      }
    }
  `,
})
export class TrackChart {
  readonly chart = input.required<Chart>();
  readonly window = input.required<TimeWindow>();
  /** The time that the pointer reads, in milliseconds. Missing if it is not on the timeline. */
  readonly time = input<number>();
  /** How far away from the pointer something can be, in milliseconds. */
  readonly reach = input(0);

  protected readonly viewBox = computed(() => viewBoxOf(this.window()));

  protected nameTick(tick: number): string {
    return this.chart().isPercent ? `${formatWhole(100 * tick)}%` : formatWhole(tick);
  }
}
