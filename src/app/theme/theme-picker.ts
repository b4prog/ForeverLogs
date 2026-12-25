import { Component, inject } from '@angular/core';
import { type Theme, ThemeStore } from './theme-store';

interface ThemeOption {
  readonly theme: Theme;
  readonly label: string;
  readonly icon: string;
}

const OPTIONS: readonly ThemeOption[] = [
  { theme: 'system', label: 'System theme', icon: 'M4 5h16v11H4zM12 16v4M8 20h8' },
  {
    theme: 'light',
    label: 'Light theme',
    icon: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5',
  },
  {
    theme: 'dark',
    label: 'Dark theme',
    icon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z',
  },
];

@Component({
  selector: 'app-theme-picker',
  template: `
    <fieldset>
      <legend class="visually-hidden">Theme</legend>
      @for (option of options; track option.theme) {
        <label [title]="option.label">
          <input
            type="radio"
            name="theme"
            [checked]="option.theme === store.theme()"
            (change)="store.select(option.theme)"
          />
          <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="option.icon" /></svg>
          <span class="visually-hidden">{{ option.label }}</span>
        </label>
      }
    </fieldset>
  `,
  styles: `
    fieldset {
      display: flex;
      margin: 0;
      padding: 2px;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
    }
    label {
      display: grid;
      position: relative;
      place-items: center;
      width: 2rem;
      height: 2rem;
    }
    input {
      position: absolute;
      inset: 0;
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
    svg {
      position: relative;
      width: 1.125rem;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 1.75;
      pointer-events: none;
    }
    input:checked + svg {
      color: var(--page);
    }
    /* This high contrast mode removes the background that marks the selected theme. */
    @media (forced-colors: active) {
      input:checked {
        border: 2px solid;
      }
      input:checked + svg {
        color: inherit;
      }
    }
  `,
})
export class ThemePicker {
  protected readonly options = OPTIONS;
  protected readonly store = inject(ThemeStore);
}
