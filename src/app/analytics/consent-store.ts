import { DestroyRef, DOCUMENT, inject, Service, signal } from '@angular/core';

/** Whether the site may count the visits of this visitor. */
export type Consent = 'allowed' | 'declined';

/** The browser tests write the same key. */
const STORAGE_KEY = 'foreverlogs.analytics';

@Service()
export class ConsentStore {
  private readonly answered = signal(read());
  /** Nothing until the visitor answers. */
  readonly consent = this.answered.asReadonly();

  constructor() {
    const view = inject(DOCUMENT).defaultView;
    // The visitor changed the answer in another tab.
    const follow = () => {
      this.answered.set(read());
    };
    view?.addEventListener('storage', follow);
    inject(DestroyRef).onDestroy(() => view?.removeEventListener('storage', follow));
  }

  answer(consent: Consent): void {
    this.answered.set(consent);
    save(consent);
  }
}

function read(): Consent | null {
  try {
    const consent = localStorage.getItem(STORAGE_KEY);
    return consent === 'allowed' || consent === 'declined' ? consent : null;
  } catch {
    // The browser blocks storage.
    return null;
  }
}

function save(consent: Consent): void {
  try {
    localStorage.setItem(STORAGE_KEY, consent);
  } catch {
    // The browser blocks storage: the answer lasts until the page is closed.
  }
}
