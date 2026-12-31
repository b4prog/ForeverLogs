import { Component, computed, input } from '@angular/core';
import type { PlayerClass } from '../combat-log/fight';
import { classColor } from '../fight/name-player';
import { WowheadPicture } from '../spell-icon/wowhead-picture';

/** Both are paths in a square of 24 by 24. */
interface Sign {
  /** What is filled. */
  shape?: string;
  /** What is only a line. */
  lines?: string;
}

/** These are our own drawings, for when the icon of the game is not there. */
const SIGNS: Readonly<Record<PlayerClass, Sign>> = {
  // The paw of a bear.
  Druid: {
    shape:
      'M12 11.5C15 11.5 17.8 15 17.3 17.6C16.8 19.9 14 19 12 19S7.2 19.9 6.7 17.6C6.2 15 9 11.5 12 11.5Z' +
      'M3.4 11a1.8 2.3 0 1 0 3.6 0a1.8 2.3 0 1 0-3.6 0Z' +
      'M7.4 6.7a1.8 2.4 0 1 0 3.6 0a1.8 2.4 0 1 0-3.6 0Z' +
      'M13 6.7a1.8 2.4 0 1 0 3.6 0a1.8 2.4 0 1 0-3.6 0Z' +
      'M17 11a1.8 2.3 0 1 0 3.6 0a1.8 2.3 0 1 0-3.6 0Z',
  },
  // A bow with an arrow.
  Hunter: { lines: 'M5 6C14 4 20 10 18 19M5 6L18 19M4.5 19.5L19.5 4.5M14.5 4.5H19.5V9.5' },
  // A snowflake.
  Mage: {
    lines:
      'M12 3.5V20.5M4.6 7.75L19.4 16.25M4.6 16.25L19.4 7.75M9.5 4.5L12 7L14.5 4.5M9.5 19.5L12 17L14.5 19.5',
  },
  // A hammer.
  Paladin: { shape: 'M4.5 4H19.5V11.5H4.5ZM10.5 11.5H13.5V21H10.5Z' },
  // A cross.
  Priest: { shape: 'M10.2 3.5H13.8V8H18.5V11.6H13.8V20.5H10.2V11.6H5.5V8H10.2Z' },
  // A dagger.
  Rogue: { shape: 'M12 2L15 7V13.5H9V7ZM6 13.5H18V16.5H6ZM10.5 16.5H13.5V22H10.5Z' },
  // A bolt of lightning.
  Shaman: { shape: 'M14 2.5L5 13.5H11L9 21.5L19 10H12.5Z' },
  // A flame.
  Warlock: {
    shape:
      'M12 2.5C13 7 18.5 9.5 18.5 14.8A6.5 6.5 0 0 1 5.5 14.8C5.5 12 7.2 10.5 7.7 8C9.3 9 10 10.2 10.2 11.5C11.7 9.5 12.4 6 12 2.5Z',
  },
  // Two swords.
  Warrior: {
    lines: 'M4.5 4.5L19.5 19.5M19.5 4.5L4.5 19.5M12.5 18.5L18.5 12.5M11.5 18.5L5.5 12.5',
  },
};

/**
 * Shows the icon of a class, whose name has to be next to it. The picture comes from Wowhead. Until it is
 * there, this shows a drawing of our own in the color of the class.
 */
@Component({
  selector: 'app-class-icon',
  imports: [WowheadPicture],
  host: { 'aria-hidden': 'true', '[style.background]': 'color()' },
  template: `
    <svg viewBox="0 0 24 24">
      <path class="shape" [attr.d]="sign().shape" />
      <path class="lines" [attr.d]="sign().lines" />
    </svg>
    <app-wowhead-picture [icon]="icon()" />
  `,
  styles: `
    /* As large as the icon of a spell. */
    :host {
      display: inline-block;
      position: relative;
      flex: none;
      box-sizing: border-box;
      width: 1.25em;
      height: 1.25em;
      padding: 0.0625em;
      border-radius: 0.1875rem;
      color: var(--surface);
      vertical-align: -0.3em;
      overflow: hidden;
      /* The high contrast mode of Windows would remove the color. */
      forced-color-adjust: none;
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    .shape {
      fill: currentColor;
    }
    .lines {
      fill: none;
      stroke: currentColor;
      stroke-width: 2.25;
    }
  `,
})
export class ClassIcon {
  readonly playerClass = input.required<PlayerClass>();

  protected readonly icon = computed(() => `classicon_${this.playerClass().toLowerCase()}`);
  protected readonly color = computed(() => classColor(this.playerClass()));
  protected readonly sign = computed(() => SIGNS[this.playerClass()]);
}
