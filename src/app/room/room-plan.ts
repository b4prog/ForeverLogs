import { Component, computed, input, signal } from '@angular/core';
import type { Room } from './room';
import { findBox, measureFloor } from './room-box';
import { drawEdges, drawLine, drawShape } from './room-paths';
import { RoomView } from './room-view';

/**
 * Draws a room from above, with north at the top. What has the attribute `marks` goes on top of the drawing,
 * and all other content between the drawing and its legend.
 */
@Component({
  selector: 'app-room-plan',
  imports: [RoomView],
  template: `
    <div class="plan" [style.--ratio]="box().width / box().height">
      <app-room-view [(zoom)]="zoom">
        <div class="drawing">
          <svg role="img" [attr.aria-label]="label()" [attr.viewBox]="viewBox()">
            <path class="floor" [attr.d]="floor()" />
            <path class="area" [class.water]="room().area?.isWater" [attr.d]="area()" />
            <path class="step" [attr.d]="areaEnd()" />
            <path class="step" [attr.d]="steps()" />
            <path class="opening" [attr.d]="edges().openings" />
            <path class="wall" [attr.d]="edges().walls" />
          </svg>
          <ng-content select="[marks]" />
        </div>
      </app-room-view>
      <div class="sizes">
        <div class="bar" [style.width.%]="(100 * zoom() * scale()) / box().width"></div>
        <div class="scale">
          <span>{{ scale() }} {{ scale() === 1 ? 'yard' : 'yards' }}</span>
          <span>{{ sides().join(' × ') }} yards, north is up</span>
        </div>
      </div>
    </div>
    <ng-content />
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
  `,
  styles: `
    :host {
      display: block;
    }
    /* The whole room is as wide as possible, but never higher than the screen. */
    .plan {
      --plan-height: var(--room-height, min(38rem, 80vh));
      margin-block: 1.25rem 0.5rem;
    }
    .drawing {
      position: relative;
    }
    /* As wide as the whole room. */
    .sizes {
      width: min(100%, var(--ratio) * var(--plan-height));
      margin-inline: auto;
    }
    svg {
      display: block;
      overflow: visible;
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
    .bar {
      box-sizing: border-box;
      height: 0.375rem;
      margin-top: 1rem;
      border: solid var(--text-muted);
      border-width: 0 2px 2px;
    }
    .scale {
      display: flex;
      flex-wrap: wrap;
      gap: 0 1rem;
      justify-content: space-between;
      color: var(--text-muted);
      font-size: 0.8125rem;
      font-variant-numeric: tabular-nums;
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

  protected readonly sides = computed(() => {
    const { width, height } = measureFloor(this.room());
    return [Math.round(width), Math.round(height)];
  });
  /** What the drawing shows. */
  protected readonly box = computed(() => findBox(this.room()));
  protected readonly viewBox = computed(() => {
    const { x, y, width, height } = this.box();
    return [x, y, width, height].join(' ');
  });
  /** How many times as large as the whole room the drawing is. */
  protected readonly zoom = signal(1);
  /** In yards. A floor from a log can be smaller than 20 yards, and so can the part that a visitor sees. */
  protected readonly scale = computed(() => findScale(this.box().width / this.zoom()));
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

/** Gives a length that fits below a drawing of this width, both in yards. */
function findScale(width: number): number {
  if (width < 10) {
    return 1;
  }
  return width < 60 ? 5 : 20;
}
