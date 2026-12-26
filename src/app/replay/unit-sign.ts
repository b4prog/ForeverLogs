import { Component, computed, input } from '@angular/core';

/** In a square of 24 by 24. The front of a creature is at the top. */
const PLAYER = 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18Z';
const CREATURE = 'M12 1L17.7 6.4A8 8 0 1 1 6.3 6.4Z';
const DEAD =
  'M5 2.5L12 9.5L19 2.5L21.5 5L14.5 12L21.5 19L19 21.5L12 14.5L5 21.5L2.5 19L9.5 12L2.5 5Z';

/** Draws a player or a creature from above. The sign gets empty as the health goes down. */
@Component({
  selector: 'app-unit-sign',
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true" [style.color]="color()">
      <g [style.rotate]="turn()">
        <path class="edge" [attr.d]="shape()" />
        <path class="line" [attr.d]="shape()" />
      </g>
      <g class="filling" [style.--empty.%]="empty()">
        <path [style.rotate]="turn()" [attr.d]="shape()" />
      </g>
    </svg>
  `,
  styles: `
    svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
      /* The high contrast mode of Windows would remove the colors. */
      forced-color-adjust: none;
    }
    g,
    path {
      transform-origin: 12px 12px;
    }
    .edge,
    .line {
      fill: var(--surface);
      stroke-linejoin: round;
    }
    /* Keeps signs apart that are on top of each other. */
    .edge {
      stroke: var(--surface);
      stroke-width: 7px;
    }
    .line {
      stroke: currentColor;
      stroke-width: 3px;
    }
    .filling {
      fill: currentColor;
      clip-path: inset(var(--empty) 0 0 0);
    }
  `,
})
export class UnitSign {
  /** As CSS has it. */
  readonly color = input.required<string>();
  readonly isCreature = input(false);
  /** From 0 to 1. */
  readonly health = input(1);
  readonly isDead = input(false);
  /** As in `UnitState`. */
  readonly facing = input(0);

  protected readonly shape = computed(() => {
    if (this.isDead()) {
      return DEAD;
    }
    return this.isCreature() ? CREATURE : PLAYER;
  });
  /** Only for a creature that is alive, because the other signs have no front. */
  protected readonly turn = computed(() =>
    this.shape() === CREATURE ? `${(-this.facing()).toFixed(2)}rad` : null,
  );
  protected readonly empty = computed(() => (this.isDead() ? 0 : 100 - 100 * this.health()));
}
