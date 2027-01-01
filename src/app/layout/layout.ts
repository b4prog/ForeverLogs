import { Component, type ElementRef, viewChild } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { version } from '../../../package.json';
import { ThemePicker } from '../theme/theme-picker';

/**
 * What is around each page, on the site and in a shared file. The `nav` that it contains goes into the header, and
 * the rest between the header and the page.
 */
@Component({
  selector: 'app-layout',
  imports: [RouterLink, RouterOutlet, ThemePicker],
  template: `
    <!-- A button, because the router would open a link to #main as a page. -->
    <button type="button" class="skip visually-hidden" (click)="focusPage()">
      Skip to content
    </button>
    <header class="floating">
      <a class="brand" routerLink="/">
        <!-- As in favicon.svg. A shared file has no other file next to it, so this cannot load that one. -->
        <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#1b2230" />
          <rect x="6" y="7" width="20" height="4" rx="2" fill="#f2b84b" />
          <rect x="6" y="14" width="14" height="4" rx="2" fill="#7cc4e8" />
          <rect x="6" y="21" width="9" height="4" rx="2" fill="#8fd694" />
        </svg>
        <span>ForeverLogs</span>
      </a>
      <ng-content select="nav" />
      <div class="end">
        <a class="version" [href]="release"
          ><span class="visually-hidden">Release notes of </span>v{{ version }}</a
        >
        <app-theme-picker />
      </div>
    </header>
    <ng-content />
    <main #main tabindex="-1">
      <router-outlet (activate)="focusNewPage()" />
    </main>
  `,
  styles: `
    /* No grid, because the header could not leave its row to stay in sight. */
    :host {
      display: flex;
      flex-direction: column;
      min-height: 100dvh;
    }
    .skip {
      position: absolute;
      top: 0.75rem;
      left: 0.75rem;
      z-index: 5;
      background: var(--surface);
    }
    /* The page grows with the window, but not so much that a row of a table is hard to follow. */
    header,
    main {
      padding-inline: max(clamp(1rem, 2vw, 2rem), (100% - 96rem) / 2);
    }
    /* Above everything else of a page, such as the list of players to compare. */
    header {
      display: flex;
      position: var(--header-position, static);
      top: 0;
      z-index: 4;
      flex-wrap: wrap;
      gap: 0.5rem 1.25rem;
      align-items: center;
      padding-block: 0.625rem;
      border-width: 0 0 1px;
      border-radius: 0;
      box-shadow:
        0 1px var(--rim),
        0 0.25rem 1rem var(--shade);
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
      flex: 1;
      padding-block: 2rem 4rem;
    }
    main:focus-visible {
      outline: none;
    }
    @media (max-width: 31rem) {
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
export class Layout {
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private hasOpenedPage = false;

  protected readonly version = version;
  /** What is new in this version. CI publishes it together with the site. */
  protected readonly release = `https://github.com/b4prog/ForeverLogs/releases/tag/v${version}`;

  /** Moves the focus to the page, past the header. */
  focusPage(): void {
    this.main().nativeElement.focus();
  }

  /** Moves the focus to the page that a link opened. Without this, it would stay on the link. */
  protected focusNewPage(): void {
    if (this.hasOpenedPage) {
      this.main().nativeElement.focus({ preventScroll: true });
    }
    this.hasOpenedPage = true;
  }
}
