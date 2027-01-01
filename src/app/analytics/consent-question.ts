import { Component, computed, inject, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type Consent, ConsentStore } from './consent-store';
import { GoogleAnalytics } from './google-analytics';

/**
 * Asks whether the site may count the visits, until the visitor answers. Both answers look the same on purpose.
 * The text is short, but it has to say what the cookies are for: without that, a yes is no valid consent.
 * "Learn more" leads to `ConsentSetting`, which has the rest of what the visitor has to know before the answer.
 * With `data-nosnippet`, search engines do not quote the question as what the site is about.
 */
@Component({
  selector: 'app-consent-question',
  imports: [RouterLink],
  template: `
    @if (isOpen()) {
      <section aria-label="Cookies" data-nosnippet>
        <p>
          This site would like to use cookies for analytics reasons (Google Analytics).
          <a routerLink="/guide" fragment="cookies">Learn more</a>
        </p>
        <div class="answers">
          <button type="button" (click)="answer('allowed')">Allow</button>
          <button type="button" (click)="answer('declined')">Decline</button>
        </div>
      </section>
    }
  `,
  styles: `
    section {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 2rem;
      align-items: center;
      padding-block: 0.75rem;
      padding-inline: max(clamp(1rem, 2vw, 2rem), (100% - 96rem) / 2);
      border-bottom: 1px solid var(--border);
      background: var(--glass);
    }
    p {
      max-width: 44rem;
      margin: 0;
    }
    .answers {
      display: flex;
      gap: 0.5rem;
    }
    button {
      min-width: 6rem;
    }
  `,
})
export class ConsentQuestion {
  private readonly store = inject(ConsentStore);
  private readonly isAvailable = inject(GoogleAnalytics).isAvailable;

  /** The question is gone, and the focus with it. */
  readonly answered = output();

  protected readonly isOpen = computed(() => this.isAvailable && this.store.consent() === null);

  protected answer(consent: Consent): void {
    this.store.answer(consent);
    this.answered.emit();
  }
}
