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
    // The visitor changed the answer in another tab, or deleted everything there, which has no key.
    const follow = ({ key }: StorageEvent) => {
      if (key === STORAGE_KEY || key === null) {
        this.answered.set(read());
      }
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
    // The answer lasts until the page is closed. An older one must not come back then, such as a yes after a no.
    forget();
  }
}

function forget(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // The browser blocks storage, so there is no older answer either.
  }
}
