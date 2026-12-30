import { Component, computed, inject } from '@angular/core';
import { ConsentStore } from './consent-store';
import { GoogleAnalytics } from './google-analytics';

/** Tells what Google Analytics gets, and lets the visitor change the answer to `ConsentQuestion`. */
@Component({
  selector: 'app-consent-setting',
  template: `
    @if (isAvailable) {
      <h2>How this site counts its visitors</h2>
      <p>
        If you allow it, this site counts its visitors with Google Analytics. Google then gets the
        kind of page that you open, such as “fight”, and the site that you came from. It also gets
        your language, the size of your screen, and which browser and system you have. As with any
        site that your browser contacts, it sees your internet address. Cookies let it recognize you
        on your next visit.
      </p>
      <p>
        It never gets your log, a character name, or which boss, player or spell you look at. If you
        do not allow it, your browser does not contact Google at all.
      </p>
      <p role="status">
        @if (isAllowed()) {
          Your visits are counted.
        } @else {
          Your visits are not counted.
        }
      </p>
      <button type="button" (click)="toggle()">
        {{ isAllowed() ? 'Stop counting my visits' : 'Allow counting my visits' }}
      </button>
    }
  `,
  styles: `
    p {
      max-width: 44rem;
    }
  `,
})
export class ConsentSetting {
  private readonly store = inject(ConsentStore);
  protected readonly isAvailable = inject(GoogleAnalytics).isAvailable;
  protected readonly isAllowed = computed(() => this.store.consent() === 'allowed');

  protected toggle(): void {
    this.store.answer(this.isAllowed() ? 'declined' : 'allowed');
  }
}
