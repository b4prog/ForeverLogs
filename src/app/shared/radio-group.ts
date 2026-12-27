import { Component, input, model } from '@angular/core';

export interface RadioOption<Value> {
  value: Value;
  name: string;
}

/** Lets the visitor choose one of a few things, which are next to each other. */
@Component({
  selector: 'app-radio-group',
  template: `
    <fieldset>
      <legend class="visually-hidden">{{ label() }}</legend>
      @for (option of options(); track option.value) {
        <label>
          <input
            type="radio"
            [name]="label()"
            [checked]="option.value === chosen()"
            (change)="chosen.set(option.value)"
          />
          <span>{{ option.name }}</span>
        </label>
      }
    </fieldset>
  `,
  styles: `
    fieldset {
      display: flex;
      margin: 0;
      padding: 0;
      border: none;
    }
    label {
      position: relative;
    }
    span {
      display: block;
      position: relative;
      padding: 0.125rem 0.5rem;
      pointer-events: none;
    }
    input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      border-radius: 0.375rem;
      appearance: none;
      cursor: pointer;
    }
    input:hover {
      background: var(--border);
    }
    input:checked {
      background: var(--text);
    }
    :checked + span {
      color: var(--page);
    }
    /* This high contrast mode removes the background that marks the choice. */
    @media (forced-colors: active) {
      input:checked {
        border: 2px solid;
      }
      :checked + span {
        color: inherit;
      }
    }
  `,
})
export class RadioGroup<Value> {
  /** What the visitor chooses, for screen readers. No other group of the page has the same one. */
  readonly label = input.required<string>();
  readonly options = input.required<readonly RadioOption<Value>[]>();
  /** The value of an option. */
  readonly chosen = model.required<Value>();
}
