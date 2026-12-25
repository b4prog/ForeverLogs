import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ThemePicker } from './theme/theme-picker';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, ThemePicker],
  template: `
    <!-- A button, because the router would open a link to #main as a page. -->
    <button type="button" class="skip visually-hidden" (click)="main.focus()">
      Skip to content
    </button>
    <header>
      <a class="brand" routerLink="/">
        <img src="favicon.svg" alt="" width="28" height="28" />
        <span>ForeverLogs</span>
      </a>
      <nav aria-label="Main">
        <a
          routerLink="/"
          routerLinkActive
          ariaCurrentWhenActive="page"
          [routerLinkActiveOptions]="{ exact: true }"
          >Home</a
        >
        <a routerLink="/guide" routerLinkActive ariaCurrentWhenActive="page">Guide</a>
      </nav>
      <app-theme-picker />
    </header>
    <main #main tabindex="-1">
      <router-outlet (activate)="focusNewPage(main)" />
    </main>
    <footer>
      <p>
        ForeverLogs is a fan project with
        <a href="https://github.com/b4prog/ForeverLogs">open source code</a>. It is not affiliated
        with or endorsed by Blizzard Entertainment or Warcraft Logs.
      </p>
    </footer>
  `,
  styles: `
    :host {
      display: grid;
      /* Without the 0, wide content in a page would make the whole site wider than the screen. */
      grid-template: auto 1fr auto / minmax(0, 1fr);
      min-height: 100dvh;
    }
    .skip {
      position: absolute;
      top: 0.75rem;
      left: 0.75rem;
      z-index: 1;
      padding: 0.5rem 1rem;
      border: 1px solid var(--text);
      border-radius: 0.375rem;
      background: var(--surface);
      color: var(--text);
      font: inherit;
    }
    header,
    main,
    footer {
      padding-inline: max(1rem, (100% - 70rem) / 2);
    }
    header {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1.5rem;
      align-items: center;
      padding-block: 0.75rem;
      border-bottom: 1px solid var(--border);
      background: var(--surface);
      font-weight: 600;
    }
    .brand {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      color: var(--text);
      font-size: 1.125rem;
      text-decoration: none;
    }
    nav {
      display: flex;
      gap: 0.5rem;
    }
    nav a {
      padding: 0.25rem 0.5rem;
      color: var(--text-muted);
      text-decoration: none;
    }
    nav a:hover {
      color: var(--text);
    }
    nav a[aria-current] {
      color: var(--text);
      /* Older Safari versions ignore a color or a thickness in the text-decoration shorthand. */
      text-decoration: underline;
      text-decoration-color: var(--accent);
      text-decoration-thickness: 3px;
      text-underline-offset: 0.5em;
    }
    app-theme-picker {
      margin-left: auto;
    }
    main {
      padding-block: 2.5rem 4rem;
    }
    main:focus-visible {
      outline: none;
    }
    footer {
      border-top: 1px solid var(--border);
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    @media (max-width: 26rem) {
      header {
        column-gap: 0.5rem;
      }
      /* Only the logo fits. The link keeps its name for screen readers. */
      .brand span {
        position: absolute;
        clip-path: inset(50%);
      }
    }
  `,
})
export class App {
  private hasOpenedPage = false;

  /** Moves the focus to the page that a link opened. Without this, it would stay on the link. */
  protected focusNewPage(main: HTMLElement): void {
    if (this.hasOpenedPage) {
      main.focus({ preventScroll: true });
    }
    this.hasOpenedPage = true;
  }
}
