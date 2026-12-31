import { Component, computed, input } from '@angular/core';
import type { Rating } from '../player-analysis/finding';

interface Sign {
  name: string;
  /** As CSS has it. */
  color: string;
  /** A line in a square of 16 by 16. */
  path: string;
}

const SIGNS: Readonly<Record<Rating, Sign>> = {
  good: { name: 'Good', color: 'var(--gain)', path: 'M4 8.5 7 11.5 12 5' },
  fair: { name: 'Could be better', color: 'var(--accent)', path: 'M4 8H12' },
  poor: { name: 'Needs work', color: 'var(--loss)', path: 'M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5' },
};

/** Tells how good a result is. The sign and the text tell it too, and not only the color. */
@Component({
  selector: 'app-rating-sign',
  template: `
    <svg viewBox="0 0 16 16" aria-hidden="true" [style.background]="sign().color">
      <path [attr.d]="sign().path" />
    </svg>
    {{ sign().name }}
  `,
  styles: `
    :host {
      display: inline-flex;
      gap: 0.375rem;
      align-items: center;
      font-size: 0.875rem;
      font-weight: 600;
    }
    svg {
      flex: none;
      width: 1rem;
      height: 1rem;
      border-radius: 0.25rem;
      /* The high contrast mode of Windows would remove the color. */
      forced-color-adjust: none;
    }
    path {
      fill: none;
      stroke: var(--surface);
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 2;
    }
  `,
})
export class RatingSign {
  readonly rating = input.required<Rating>();

  protected readonly sign = computed(() => SIGNS[this.rating()]);
}
