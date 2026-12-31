import { Component, input, output } from '@angular/core';
import type { ReplayUnit } from './replay';
import { UnitBars } from './unit-bars';

/** Shows the bars of a player or a boss, and lets the visitor choose it. */
@Component({
  selector: 'app-unit-button',
  imports: [UnitBars],
  template: `
    <button type="button" [attr.aria-pressed]="isChosen()" (click)="clicked.emit(unit().id)">
      <app-unit-bars [unit]="unit()" />
    </button>
  `,
  styles: `
    button {
      display: block;
      width: 100%;
      padding: 0.125rem 0;
      border-width: 0;
      background: none;
      line-height: 1.375;
      text-align: left;
    }
    button:hover {
      background: var(--hover);
    }
    button[aria-pressed='true'] {
      --frame: var(--link);
      font-weight: 700;
    }
  `,
})
export class UnitButton {
  readonly unit = input.required<ReplayUnit>();
  readonly isChosen = input(false);

  /** The visitor clicked on the unit with this ID. */
  readonly clicked = output<string>();
}
