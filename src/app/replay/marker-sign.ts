import { Component, computed, input } from '@angular/core';

interface Sign {
  /** As CSS has it. */
  color: string;
  /** In a square of 24 by 24. */
  path: string;
}

/** By the number of the marker in the log. These are our own drawings, in colors that the site already has. */
const SIGNS: readonly Sign[] = [
  { color: 'var(--shaman)', path: 'M7 7H17V17H7Z' },
  { color: 'var(--gain)', path: 'M5.5 7.5H18.5L12 18.5Z' },
  { color: 'var(--warlock)', path: 'M12 4.5L18 12L12 19.5L6 12Z' },
  {
    color: 'var(--loss)',
    path: 'M8 6L12 10L16 6L18 8L14 12L18 16L16 18L12 14L8 18L6 16L10 12L6 8Z',
  },
  {
    color: 'var(--rogue)',
    path: 'M12 4L14.2 9.6L20 10L15.5 13.7L17 19.5L12 16.2L7 19.5L8.5 13.7L4 10L9.8 9.6Z',
  },
  { color: 'var(--druid)', path: 'M12 6A6 6 0 1 1 12 18A6 6 0 1 1 12 6Z' },
  { color: 'var(--priest)', path: 'M14 5A7.5 7.5 0 1 0 19 15A6 6 0 0 1 14 5Z' },
  {
    color: 'var(--text)',
    path: 'M12 5A6 5.5 0 0 0 8.5 15V18H15.5V15A6 5.5 0 0 0 12 5ZM8.7 10.5H11V13H8.7ZM13 10.5H15.3V13H13Z',
  },
];

/** Draws a raid marker that lies on the ground. */
@Component({
  selector: 'app-marker-sign',
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true" [style.color]="sign()?.color">
      <circle cx="12" cy="12" r="11" />
      <path [attr.d]="sign()?.path" />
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
    circle {
      fill: var(--surface);
      stroke: currentColor;
      stroke-width: 1.5px;
    }
    path {
      fill: currentColor;
    }
  `,
})
export class MarkerSign {
  /** As in `WorldMarkerPlacedEvent`. */
  readonly marker = input.required<number>();

  protected readonly sign = computed(() => SIGNS[this.marker()]);
}
