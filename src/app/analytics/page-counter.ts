import { effect, inject, Service } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { distinctUntilChanged, filter, map } from 'rxjs';
import { ConsentStore } from './consent-store';
import { GoogleAnalytics } from './google-analytics';

/** What a route calls its page in Google Analytics. It must be the same for each log and each fight. */
export interface CountedPage {
  countedAs: string;
}

/** Counts each page that the visitor opens, from when the visitor allows it. */
@Service()
export class PageCounter {
  private readonly analytics = inject(GoogleAnalytics);
  private readonly consent = inject(ConsentStore).consent;
  private readonly router = inject(Router);
  private readonly page = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      // What the visitor chooses on a page, such as a player, also changes the address, and so does a jump to a
      // part of the page. That is no new page.
      map(({ urlAfterRedirects }) => urlAfterRedirects.split(/[?#]/)[0]),
      distinctUntilChanged(),
      map(() => this.findPage()),
    ),
    // Two fights have the same name, but are two pages.
    { equal: () => false },
  );

  constructor() {
    if (this.analytics.isAvailable) {
      effect(() => {
        this.follow(this.page());
      });
    }
  }

  private follow(page: CountedPage | undefined): void {
    if (this.consent() !== 'allowed') {
      this.analytics.stop();
    } else if (page) {
      this.analytics.count(page.countedAs);
    }
  }

  private findPage(): CountedPage | undefined {
    return this.router.routerState.snapshot.root.firstChild?.data as CountedPage | undefined;
  }
}
