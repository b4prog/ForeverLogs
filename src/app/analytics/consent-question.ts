import { Component, computed, inject, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type Consent, ConsentStore } from './consent-store';
import { GoogleAnalytics } from './google-analytics';

/** Asks whether the site may count the visits, until the visitor answers. Both answers look the same on purpose. */
@Component({
  selector: 'app-consent-question',
  imports: [RouterLink],
  template: `
    @if (isOpen()) {
      <section aria-labelledby="consent-question">
        <div>
          <h2 id="consent-question">May this site count your visits?</h2>
          <p>
            It would use Google Analytics, which stores cookies. Google never gets anything from
            your logs. The <a routerLink="/guide">guide</a> tells what it gets, and lets you change
            your answer.
          </p>
        </div>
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
      background: var(--surface);
    }
    h2,
    p {
      max-width: 44rem;
      margin: 0;
    }
    h2 {
      font-size: 1rem;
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
