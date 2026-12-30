import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { version } from '../../package.json';
import { ConsentQuestion } from './analytics/consent-question';
import { PageCounter } from './analytics/page-counter';
import { ThemePicker } from './theme/theme-picker';

@Component({
  selector: 'app-root',
  imports: [ConsentQuestion, RouterLink, RouterLinkActive, RouterOutlet, ThemePicker],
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
      <div class="end">
        <a class="version" [href]="release"
          ><span class="visually-hidden">Release notes of </span>v{{ version }}</a
        >
        <app-theme-picker />
      </div>
    </header>
    <app-consent-question (answered)="main.focus()" />
    <main #main tabindex="-1">
      <router-outlet (activate)="focusNewPage(main)" />
    </main>
  `,
  styles: `
    :host {
      display: grid;
      /* Without the 0, wide content in a page would make the whole site wider than the screen. */
      grid-template: auto auto 1fr / minmax(0, 1fr);
      min-height: 100dvh;
    }
    .skip {
      position: absolute;
      top: 0.75rem;
      left: 0.75rem;
      z-index: 1;
    }
    /* The page grows with the window, but not so much that a row of a table is hard to follow. */
    header,
    main {
      padding-inline: max(clamp(1rem, 2vw, 2rem), (100% - 96rem) / 2);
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
    .end {
      display: flex;
      gap: 0.75rem;
      align-items: center;
      margin-left: auto;
    }
    .version {
      color: var(--text-muted);
      font-size: 0.875rem;
      font-weight: 400;
    }
    .version:hover {
      color: var(--text);
    }
    main {
      padding-block: 2.5rem 4rem;
    }
    main:focus-visible {
      outline: none;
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

  protected readonly version = version;
  /** What is new in this version. CI publishes it together with the site. */
  protected readonly release = `https://github.com/b4prog/ForeverLogs/releases/tag/v${version}`;

  constructor() {
    // It follows the router from the start, and nothing else needs it.
    inject(PageCounter);
  }

  /** Moves the focus to the page that a link opened. Without this, it would stay on the link. */
  protected focusNewPage(main: HTMLElement): void {
    if (this.hasOpenedPage) {
      main.focus({ preventScroll: true });
    }
    this.hasOpenedPage = true;
  }
}
