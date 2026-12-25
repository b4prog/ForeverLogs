import { DOCUMENT, inject, Service, signal } from '@angular/core';

/** `system` follows the setting of the visitor's device. */
export type Theme = 'system' | 'light' | 'dark';

/** The script in `index.html` reads the same key. */
const STORAGE_KEY = 'foreverlogs.theme';

@Service()
export class ThemeStore {
  private readonly rootStyle = inject(DOCUMENT).documentElement.style;
  private readonly selected = signal(toTheme(this.rootStyle.colorScheme));
  readonly theme = this.selected.asReadonly();

  select(theme: Theme): void {
    this.selected.set(theme);
    this.rootStyle.colorScheme = theme === 'system' ? '' : theme;
    save(theme);
  }
}

function toTheme(colorScheme: string): Theme {
  return colorScheme === 'light' || colorScheme === 'dark' ? colorScheme : 'system';
}

function save(theme: Theme): void {
  try {
    if (theme === 'system') {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, theme);
    }
  } catch {
    // The browser blocks storage: the choice lasts until the page is closed.
  }
}
