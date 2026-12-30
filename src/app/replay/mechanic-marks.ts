import { Component, computed, input } from '@angular/core';
import type { Point } from '../room/room';
import { type Box, placeIn } from '../room/room-box';
import { SpellIcon } from '../spell-icon/spell-icon';
import type { ShownMechanics } from './mechanic-replay';

/** Around a player whom something just hit, in a square of 24 by 24 with the middle at 0 0. */
const RAYS = Array.from({ length: 10 }, (_, index) => {
  const angle = (index * Math.PI) / 5;
  const [x, y] = [Math.sin(angle), -Math.cos(angle)];
  return `M${(8.5 * x).toFixed(2)} ${(8.5 * y).toFixed(2)}L${(11.5 * x).toFixed(2)} ${(11.5 * y).toFixed(2)}`;
}).join('');

/** Shows what the mechanics of a boss do, on top of the drawing of a room and below the signs of the units. */
@Component({
  selector: 'app-mechanic-marks',
  imports: [SpellIcon],
  host: { 'aria-hidden': 'true' },
  template: `
    <svg class="areas" [attr.viewBox]="viewBox()">
      @for (area of shown().areas; track area.id) {
        <g
          [class.guess]="area.now.isGuess"
          [style.color]="area.color"
          [attr.transform]="area.transform"
        >
          <path [class.active]="area.isActive" [attr.d]="area.shape.outline" />
          @if (area.isActive) {
            <path
              class="hatching"
              [class.helpful]="area.isHelpful"
              [attr.d]="area.shape.hatching"
            />
          }
        </g>
      }
      @for (link of shown().links; track link.id) {
        <line
          [class.guess]="link.start.isGuess || link.now.isGuess"
          [style.color]="link.color"
          [attr.x1]="-link.start.y"
          [attr.y1]="-link.start.x"
          [attr.x2]="-link.now.y"
          [attr.y2]="-link.now.x"
        />
      }
    </svg>
    @for (mark of icons(); track mark.id) {
      <app-spell-icon
        class="mark"
        [spellId]="mark.spellId"
        [style.--color]="mark.color"
        [style.--left]="mark.left"
        [style.--top]="mark.top"
      />
    }
    @for (mark of hits(); track mark.id) {
      <svg
        class="mark hit"
        viewBox="-12 -12 24 24"
        [class.guess]="mark.now.isGuess"
        [style.color]="mark.color"
        [style.--left]="mark.left"
        [style.--top]="mark.top"
      >
        <path [attr.d]="rays" />
      </svg>
    }
    @for (mark of carried(); track mark.id) {
      <div
        class="mark carried"
        [class.chosen]="mark.player === chosen()"
        [class.guess]="mark.now.isGuess"
        [style.--color]="mark.color"
        [style.--left]="mark.left"
        [style.--top]="mark.top"
        [style.--position]="mark.position"
      >
        <div class="badge">
          <app-spell-icon [spellId]="mark.spellId" />
          @if (mark.stacks > 1) {
            <span>{{ mark.stacks }}</span>
          }
        </div>
      </div>
    }
  `,
  styles: `
    /* The high contrast mode of Windows would remove the colors. */
    :host {
      position: absolute;
      inset: 0;
      container-type: size;
      forced-color-adjust: none;
      /* As large as the sign of a player in UnitMarks. */
      --sign: clamp(0.625rem, 1.9cqw, 1rem);
    }
    .areas {
      position: absolute;
      width: 100%;
      height: 100%;
    }
    path,
    line {
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-width: 2px;
      vector-effect: non-scaling-stroke;
    }
    .active {
      fill: currentColor;
      fill-opacity: 0.12;
    }
    .hatching {
      stroke-opacity: 0.6;
      stroke-width: 1px;
    }
    /* The plus signs tell what helps from what hurts, so they need more contrast. */
    .helpful {
      stroke-opacity: 1;
    }
    /* The places are in percent of the drawing, as in UnitMarks. */
    .mark {
      position: absolute;
      top: 0;
      left: 0;
      translate: calc(var(--left) * 1cqw - 50%) calc(var(--top) * 1cqh - 50%);
    }
    .hit {
      width: calc(3 * var(--sign));
      height: calc(3 * var(--sign));
    }
    .hit path {
      stroke-width: 2.5px;
    }
    /* Each ring of a player is around the one before. */
    .carried {
      --ring: calc(1.75 * var(--sign));
      box-sizing: border-box;
      width: calc(var(--ring) + var(--position) * 0.5rem);
      height: calc(var(--ring) + var(--position) * 0.5rem);
      border: 3px solid var(--color);
      border-radius: 50%;
      box-shadow:
        0 0 0 1px var(--surface),
        inset 0 0 0 1px var(--surface);
    }
    /* Around the outline of the sign too. */
    .chosen {
      --ring: calc(var(--sign) + 1.25rem);
    }
    /* Small on a phone, where it would hide the area around it. */
    app-spell-icon.mark {
      outline: 1.5px solid var(--color);
      font-size: clamp(0.5rem, 1.6cqw, 0.8rem);
    }
    /* At the top right of the ring. Each one is above the one before. */
    .badge {
      display: flex;
      position: absolute;
      bottom: calc(50% + 0.35 * var(--ring) + var(--position) * 1.75em);
      left: calc(50% + 0.35 * var(--ring));
      border-radius: 0.125rem;
      outline: 2px solid var(--color);
      background: var(--surface);
      font-size: max(0.625rem, 0.8 * var(--sign));
      font-weight: 700;
      line-height: 1.25;
    }
    span {
      padding-inline: 0.25em;
    }
    .guess {
      opacity: 0.5;
    }
  `,
})
export class MechanicMarks {
  /** What the drawing shows. */
  readonly box = input.required<Box>();
  readonly shown = input.required<ShownMechanics>();
  /** As in `UnitMarks`. */
  readonly chosen = input<string>();

  protected readonly rays = RAYS;
  protected readonly viewBox = computed(() => {
    const { x, y, width, height } = this.box();
    return [x, y, width, height].join(' ');
  });
  protected readonly icons = computed(() =>
    this.shown().areas.flatMap(({ spellId, ...area }) =>
      spellId === undefined ? [] : this.place({ ...area, spellId }),
    ),
  );
  /** The outer rings come first, because they would hide the icons of the inner ones. */
  protected readonly carried = computed(() =>
    this.shown()
      .carried.flatMap((mark) => this.place(mark))
      .reverse(),
  );
  protected readonly hits = computed(() => this.shown().hits.flatMap((mark) => this.place(mark)));

  /** Leaves out what is outside of the drawing. */
  private place<T extends { now: Point }>(mark: T) {
    const place = placeIn(this.box(), mark.now);
    return place ? [{ ...mark, ...place }] : [];
  }
}
