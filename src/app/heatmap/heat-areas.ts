import { Component, computed, input } from '@angular/core';
import type { Room } from '../room/room';
import { findBox } from '../room/room-box';
import { drawShape } from '../room/room-paths';
import type { HeatArea } from './draw-heat';

/** Colors the areas of a heatmap on top of the drawing of a room, but never beyond its floor. */
@Component({
  selector: 'app-heat-areas',
  template: `
    <svg role="img" [attr.aria-label]="label()" [attr.viewBox]="viewBox()">
      <clipPath id="heat-floor">
        <path clip-rule="evenodd" [attr.d]="floor()" />
      </clipPath>
      <g clip-path="url(#heat-floor)">
        @for (area of areas(); track area.share) {
          <path [attr.d]="area.path" [style.fill]="'var(--heat-' + area.share + ')'" />
        }
      </g>
    </svg>
  `,
  styles: `
    /* The lines of the room stay in sight. */
    svg {
      display: block;
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      opacity: 0.85;
      /* The high contrast mode of Windows would remove the colors. */
      forced-color-adjust: none;
    }
    g path {
      fill-rule: evenodd;
      stroke: var(--surface);
      stroke-width: 1px;
      vector-effect: non-scaling-stroke;
    }
    /* The green of the largest area alone hardly stands out from the floor. */
    g path:first-child {
      stroke: var(--heat-edge);
    }
  `,
})
export class HeatAreas {
  readonly room = input.required<Room>();
  readonly areas = input.required<readonly HeatArea[]>();
  /** What the heatmap shows, for those who do not see it. */
  readonly label = input.required<string>();

  protected readonly viewBox = computed(() => {
    const { x, y, width, height } = findBox(this.room());
    return [x, y, width, height].join(' ');
  });
  protected readonly floor = computed(() => drawShape(this.room().floor));
}
