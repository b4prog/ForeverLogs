import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ConsentQuestion } from './analytics/consent-question';
import { PageCounter } from './analytics/page-counter';
import { Layout } from './layout/layout';

@Component({
  selector: 'app-root',
  imports: [ConsentQuestion, Layout, RouterLink, RouterLinkActive],
  template: `
    <app-layout #layout>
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
      <app-consent-question (answered)="layout.focusPage()" />
    </app-layout>
  `,
})
export class App {
  constructor() {
    // It follows the router from the start, and nothing else needs it.
    inject(PageCounter);
  }
}
