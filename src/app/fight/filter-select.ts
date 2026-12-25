import { Component, input, output } from '@angular/core';

export interface FilterOption {
  id: string;
  name: string;
}

/** Lets the visitor choose one of several things, such as a player, or all of them. */
@Component({
  selector: 'app-filter-select',
  template: `
    <label>
      {{ label() }}
      <select #select (change)="chosen.emit(select.value || undefined)">
        <option value="">{{ all() }}</option>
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
      gap: 0.25rem;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    /* Safari ignores the padding above and below the text, so the height is explicit. */
    select {
      min-width: 12rem;
      max-width: 100%;
      height: 2.125rem;
      padding: 0 0.5rem;
      border: 1px solid var(--text-muted);
      border-radius: 0.375rem;
      background: var(--surface);
      color: var(--text);
      font: inherit;
      font-size: 1rem;
    }
  `,
})
export class FilterSelect {
  readonly label = input.required<string>();
  /** The name of the option that does not leave anything out. */
  readonly all = input.required<string>();
  readonly options = input.required<readonly FilterOption[]>();
  /** The ID of an option. Missing for all of them. */
  readonly selected = input<string>();

  /** The visitor chose an option, or all of them if there is no ID. */
  readonly chosen = output<string | undefined>();
}
