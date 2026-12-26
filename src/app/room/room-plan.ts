import { Component, computed, input } from '@angular/core';
import { pointsOf, type Room } from './room';
import { drawEdges, drawLine, drawShape } from './room-paths';

/** In yards. This much of what nobody knows is around a floor from a log. */
const MARGIN = 5;

/** Draws a room from above, with north at the top. */
@Component({
  selector: 'app-room-plan',
  template: `
    <figure>
      <figcaption>
        <b>The room from above</b>
        <span>{{ sides().join(' × ') }} yards, north is up</span>
      </figcaption>
      <div class="plan" [style.--ratio]="box().width / box().height">
        <svg class="drawing" role="img" [attr.aria-label]="label()" [attr.viewBox]="viewBox()">
          <path class="floor" [attr.d]="floor()" />
          <path class="area" [class.water]="room().area?.isWater" [attr.d]="area()" />
          <path class="step" [attr.d]="areaEnd()" />
          <path class="step" [attr.d]="steps()" />
          <path class="opening" [attr.d]="edges().openings" />
          <path class="wall" [attr.d]="edges().walls" />
        </svg>
        <div class="scale" aria-hidden="true">
          <div class="bar" [style.width.%]="(100 * scale()) / box().width"></div>
          {{ scale() }} yards
        </div>
      </div>
      <ul>
        @for (sign of signs(); track sign.type) {
          <li>
            <svg class="sign" viewBox="0 0 28 14" aria-hidden="true">
              <path [class]="sign.type" d="M1 7H27" />
            </svg>
            {{ sign.name }}
          </li>
        }
        @if (room().area; as area) {
          <li>
            <svg class="sign" viewBox="0 0 28 14" aria-hidden="true">
              <path class="area" [class.water]="area.isWater" d="M1 1H27V13H1Z" />
              <path class="step" d="M1 1H27V13H1Z" />
            </svg>
            {{ area.name }}
          </li>
        }
      </ul>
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
      justify-content: space-between;
    }
    figcaption span {
      color: var(--text-muted);
      font-variant-numeric: tabular-nums;
    }
    /* As wide as possible, but never higher than the screen. */
    .plan {
      width: min(100%, var(--ratio) * min(38rem, 80vh));
      margin: 1.25rem auto;
    }
    svg {
      display: block;
      overflow: visible;
    }
    .drawing {
      background: var(--solid);
    }
    path {
      fill: none;
      stroke-linecap: round;
      stroke-linejoin: round;
      vector-effect: non-scaling-stroke;
    }
    .floor,
    .area {
      fill: var(--surface);
      fill-rule: evenodd;
    }
    .area {
      fill: color-mix(in srgb, var(--surface), var(--accent) 12%);
    }
    .water {
      fill: color-mix(in srgb, var(--surface), var(--link) 15%);
    }
    .wall,
    .opening,
    .step {
      stroke: var(--text-muted);
      stroke-width: 1px;
    }
    .wall {
      stroke-width: 2.5px;
    }
    .opening {
      stroke-dasharray: 2 5;
    }
    .scale {
      margin-top: 1rem;
      color: var(--text-muted);
      font-size: 0.8125rem;
    }
    .bar {
      box-sizing: border-box;
      height: 0.375rem;
      border: solid var(--text-muted);
      border-width: 0 2px 2px;
    }
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1.5rem;
      margin: 0;
      padding: 0;
      font-size: 0.875rem;
      list-style: none;
    }
    li {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }
    .sign {
      flex: none;
      width: 1.75rem;
      height: 0.875rem;
    }
  `,
})
export class RoomPlan {
  readonly room = input.required<Room>();
  /** The name of the encounter. */
  readonly name = input.required<string>();

  /** Where the floor ends, in the coordinates of the SVG. */
  private readonly limits = computed(() => {
    const corners = this.room().floor.flatMap(pointsOf);
    const [west, east] = findLimits(corners.map(({ y }) => -y));
    const [north, south] = findLimits(corners.map(({ x }) => -x));
    return { west, east, north, south };
  });
  protected readonly sides = computed(() => {
    const { west, east, north, south } = this.limits();
    return [Math.round(east - west), Math.round(south - north)];
  });
  /** What the drawing shows. */
  protected readonly box = computed(() => {
    const { west, east, north, south } = this.limits();
    const margin = this.room().frame ? 0 : MARGIN;
    return {
      x: west - margin,
      y: north - margin,
      width: east - west + 2 * margin,
      height: south - north + 2 * margin,
    };
  });
  protected readonly viewBox = computed(() => {
    const { x, y, width, height } = this.box();
    return [x, y, width, height].join(' ');
  });
  /** In yards. A floor from a log can be smaller than 20 yards. */
  protected readonly scale = computed(() => (this.box().width < 60 ? 5 : 20));
  protected readonly label = computed(
    () => `The room of ${this.name()}, ${this.sides().join(' by ')} yards`,
  );

  // The parts of the drawing, as path data.
  protected readonly floor = computed(() => drawShape(this.room().floor));
  protected readonly edges = computed(() => drawEdges(this.room().floor, this.room().frame));
  protected readonly area = computed(() => drawShape(this.room().area?.outlines ?? []));
  /** Has no line where the area goes on and only the drawing ends. */
  protected readonly areaEnd = computed(
    () => drawEdges(this.room().area?.outlines ?? [], this.room().frame).walls,
  );
  protected readonly steps = computed(() => (this.room().steps ?? []).map(drawLine).join(''));

  /** Explains the lines that the drawing has. */
  protected readonly signs = computed(() => {
    const { walls, openings } = this.edges();
    const opening = this.room().frame ? 'The place goes on' : 'Nobody went further';
    return [
      { type: 'wall', name: 'Wall or obstacle', path: walls },
      { type: 'opening', name: opening, path: openings },
      { type: 'step', name: 'Step or low edge', path: this.steps() },
    ].filter(({ path }) => path !== '');
  });
}

function findLimits(values: number[]): [number, number] {
  return [Math.min(...values), Math.max(...values)];
}
