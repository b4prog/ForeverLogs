import { Component, computed, input } from '@angular/core';
import type { Moment } from '../combat-log/track';

/** Shows the health of a player or a creature, and its resource under it. */
@Component({
  selector: 'app-state-bars',
  template: `
    @let resource = now()?.resource;
    <span class="bar health">
      <span [style.width.%]="health()" [style.background]="color()"></span>
    </span>
    @if (resource || isPlayer()) {
      <span class="bar resource" [class.none]="!resource">
        @if (resource) {
          <span
            [style.width.%]="toPercentage(resource.part)"
            [style.background]="'var(--' + resource.kind + ')'"
          ></span>
        }
      </span>
    }
    @if (resource) {
      &ngsp;<span class="visually-hidden"
        >{{ toPercentage(resource.part) }}% {{ resource.kind }}</span
      >
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .bar {
      display: block;
      height: var(--height, 0.25rem);
      border-radius: 0.125rem;
      background: var(--border);
      overflow: hidden;
      /* The high contrast mode of Windows would remove the colors, and the bar with them. */
      forced-color-adjust: none;
    }
    .resource {
      height: 0.1875rem;
      margin-block: 1px;
    }
    .none {
      background: none;
    }
    .bar span {
      display: block;
      height: 100%;
    }
  `,
})
export class StateBars {
  /** Missing as in `ReplayUnit`. */
  readonly now = input.required<Moment | undefined>();
  /** The color of the health, as CSS has it. */
  readonly color = input.required<string>();
  /** A player always has the place for a resource, so that nothing moves once the log tells it. */
  readonly isPlayer = input(false);

  protected readonly toPercentage = toPercentage;
  protected readonly health = computed(() => toPercentage(this.now()?.health ?? 0));
}

/** Rounded up, so that 0 means that nothing is left. */
export function toPercentage(part: number): number {
  return Math.ceil(100 * part);
}
