import { Component, input } from '@angular/core';
import { SpellIcon } from '../spell-icon/spell-icon';

/** What the inspector of a hit says about an effect that was active. */
export interface EffectText {
  spellId: number;
  name: string;
  /** What it does, such as `20% less physical damage taken`. Empty if the catalog does not have it. */
  text: string;
  /** Who gave it and when, such as `from Ilvara, 0:12.500 to 0:27.500`. */
  detail: string;
}

@Component({
  selector: 'app-effect-list',
  imports: [SpellIcon],
  template: `
    <ul>
      @for (effect of effects(); track $index) {
        <li>
          <app-spell-icon [spellId]="effect.spellId" /> &ngsp;<b>{{ effect.name }}</b>
          {{ effect.text }}
          <small>{{ effect.detail }}</small>
        </li>
      }
    </ul>
  `,
  styles: `
    ul {
      display: grid;
      gap: 0.375rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    b {
      margin-right: 0.125rem;
    }
    small {
      display: block;
      color: var(--text-muted);
      font-size: 0.75rem;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class EffectList {
  readonly effects = input.required<readonly EffectText[]>();
}
