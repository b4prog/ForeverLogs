import { Component, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import { ClassIcon } from '../class-icon/class-icon';
import type { PlayerClass } from '../combat-log/fight';

export interface LinkOption {
  id: string;
  name: string;
  /** What the link changes in the address of the page. */
  choices: Params;
  /** The path of another page that the link opens, for the router. Missing if the visitor stays on this one. */
  path?: readonly (string | number)[];
  /** Gives the link its icon. Missing if it stands for no player, or if the site does not know the class. */
  playerClass?: PlayerClass;
}

/** Lets the visitor choose one of a few things that the page can show, such as what the rows of a table are. */
@Component({
  selector: 'app-link-group',
  imports: [ClassIcon, RouterLink],
  host: { role: 'group', '[attr.aria-label]': 'label()' },
  template: `
    <span aria-hidden="true">{{ label() }}</span>
    @for (option of options(); track option.id) {
      <a
        [routerLink]="option.path ?? []"
        [queryParams]="option.choices"
        queryParamsHandling="merge"
        scroll="manual"
        [attr.aria-current]="option.id === current() || null"
      >
        @if (option.playerClass; as playerClass) {
          <app-class-icon [playerClass]="playerClass" />
          {{ option.name }}<span class="visually-hidden">, {{ playerClass }}</span>
        } @else {
          {{ option.name }}
        }
      </a>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
      align-items: center;
    }
    /* Several groups below each other can line up. */
    :host > span {
      min-width: var(--label-width, 0);
      margin-right: 0.5rem;
      font-weight: 700;
    }
    a {
      padding: 0.25rem 0.75rem;
      border-radius: 0.375rem;
      color: var(--text);
      text-decoration: none;
    }
    a:hover {
      background: var(--border);
    }
    a[aria-current] {
      background: var(--text);
      color: var(--page);
      text-decoration: none;
    }
    /* This high contrast mode removes the background that marks the choice. */
    @media (forced-colors: active) {
      a[aria-current] {
        border: 2px solid;
      }
    }
    @media (max-width: 26rem) {
      :host > span {
        width: 100%;
      }
    }
  `,
})
export class LinkGroup {
  /** What the visitor chooses. The names of the options complete it, as in `Damage by Player`. */
  readonly label = input.required<string>();
  readonly options = input.required<readonly LinkOption[]>();
  /** The ID of the option that the page shows. */
  readonly current = input.required<string>();
}
