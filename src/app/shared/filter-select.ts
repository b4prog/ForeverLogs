import { Component, input, output } from '@angular/core';

export interface FilterOption {
  id: string;
  name: string;
}

/** Lets the visitor choose one of several things, such as a player, instead of the usual one. */
@Component({
  selector: 'app-filter-select',
  template: `
    <label [class.plain]="isPlain()">
      <span [class.visually-hidden]="isPlain()">{{ label() }}</span>
      <select #select (change)="chosen.emit(select.value || undefined)">
        @if (usual(); as usual) {
          <option value="">{{ usual }}</option>
        }
        @for (option of options(); track option.id) {
          <option [value]="option.id" [selected]="option.id === selected()">
            {{ option.name }}
          </option>
        }
      </select>
    </label>
  `,
  styles: `
    label {
      display: grid;
      position: relative;
      gap: 0.25rem;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    select {
      min-width: 12rem;
      max-width: 100%;
      height: 2.25rem;
      padding: 0 2rem 0 0.75rem;
      border: 1px solid var(--text-muted);
      border-radius: 0.625rem;
      appearance: none;
      background: var(--field);
      color: var(--text);
      font: inherit;
      font-size: 1rem;
      text-overflow: ellipsis;
      cursor: pointer;
    }
    select:hover {
      background: var(--border);
    }
    /* On Windows, the open list has the colors of the page. Nothing lies behind it that could shine through. */
    option {
      background: var(--surface);
    }
    /* The arrow of the list. */
    label::after {
      position: absolute;
      right: 0.875rem;
      bottom: 0.9375rem;
      width: 0.375rem;
      height: 0.375rem;
      border: solid var(--text);
      border-width: 0 2px 2px 0;
      content: '';
      pointer-events: none;
      rotate: 45deg;
    }
    .plain select {
      min-width: 0;
      max-width: 12rem;
      height: 2rem;
      border-radius: 0.5rem;
      font-size: 0.875rem;
    }
    .plain::after {
      bottom: 0.8125rem;
    }
  `,
})
export class FilterSelect {
  readonly label = input.required<string>();
  /** The name of the option that stands for no choice, such as `All players`. Missing if there has to be one. */
  readonly usual = input<string>();
  readonly options = input.required<readonly FilterOption[]>();
  /** Whether the options explain what they are for. Then only screen readers need the label, and the list is smaller. */
  readonly isPlain = input(false);
  /** The ID of an option. Missing for the usual one. */
  readonly selected = input<string>();

  /** The visitor chose an option, or the usual one if there is no ID. */
  readonly chosen = output<string | undefined>();
}
