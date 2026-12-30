import { DOCUMENT, inject, InjectionToken, isDevMode, Service } from '@angular/core';
import { GOOGLE_ANALYTICS_ID } from './google-analytics-id';

/** Empty while nothing should be counted, such as with `make start` and in the unit tests. */
export const MEASUREMENT_ID = new InjectionToken<string>('MEASUREMENT_ID', {
  factory: () => (isDevMode() ? '' : GOOGLE_ANALYTICS_ID),
});

/** Also starts the names of the cookies, because all sites on `b4prog.github.io` share them. */
const COOKIE_PREFIX = 'foreverlogs';

/** What `analytics.html` has. */
type AnalyticsWindow = Window & { gtag?: (...command: unknown[]) => void };

/**
 * Sends the names of the pages that the visitor opens to Google Analytics, and nothing else about them.
 *
 * The script of Google can report the address and the title of a page on its own, and those of this site have
 * the GUIDs of players and the names of bosses. So it runs in a hidden frame with an address that never changes.
 * Whatever the settings in Google Analytics are, there is nothing else for it to report.
 */
@Service()
export class GoogleAnalytics {
  private readonly id = inject(MEASUREMENT_ID);
  private readonly document = inject(DOCUMENT);
  /** The address of the site, without the page. */
  private readonly site = new URL('.', this.document.baseURI);
  private frame: HTMLIFrameElement | null = null;
  /** The pages from before the frame was ready. */
  private waiting: string[] = [];
  private hasCounted = false;

  readonly isAvailable = this.id !== '';

  /** Only call this if the visitor allowed it. The first call loads the script of Google. */
  count(page: string): void {
    this.waiting.push(page);
    if (this.frame) {
      this.sendWaiting();
    } else {
      this.frame = this.openFrame();
    }
  }

  /** Stops the script of Google and deletes its cookies, so that Google does not recognize the visitor later. */
  stop(): void {
    if (this.frame?.contentWindow) {
      // Without this, the script can send a last report when its frame goes away.
      Object.assign(this.frame.contentWindow, { [`ga-disable-${this.id}`]: true });
    }
    this.frame?.remove();
    this.frame = null;
    this.waiting = [];
    this.deleteCookies();
  }

  private openFrame(): HTMLIFrameElement {
    const frame = this.document.createElement('iframe');
    frame.hidden = true;
    frame.src = new URL('analytics.html', this.site).href;
    frame.addEventListener('load', () => {
      this.start(frame);
    });
    this.document.body.append(frame);
    return frame;
  }

  private start(frame: HTMLIFrameElement): void {
    const gtag = findGtag(frame);
    if (!gtag || !frame.contentDocument) {
      return;
    }
    gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    // This has to come before `js`. Then the script starts on its own, and would ignore a `config`.
    gtag('set', {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_prefix: COOKIE_PREFIX,
      cookie_domain: 'none',
      cookie_path: this.site.pathname,
      page_location: this.site.href,
    });
    gtag('js', new Date());
    const script = frame.contentDocument.createElement('script');
    script.src = `https://www.googletagmanager.com/gtag/js?id=${this.id}`;
    frame.contentDocument.head.append(script);
    this.sendWaiting();
  }

  private sendWaiting(): void {
    const gtag = this.frame && findGtag(this.frame);
    if (!gtag) {
      return;
    }
    for (const page of this.waiting) {
      gtag('event', 'page_view', {
        page_title: page,
        page_location: new URL(page, this.site).href,
        // Where the visitor came from counts once. After that, it was a page of this site.
        page_referrer: this.hasCounted ? this.site.href : this.document.referrer,
      });
      this.hasCounted = true;
    }
    this.waiting = [];
  }

  private deleteCookies(): void {
    const names = this.document.cookie.split('; ').map((cookie) => cookie.split('=')[0] ?? '');
    for (const name of names.filter((name) => name.startsWith(`${COOKIE_PREFIX}_ga`))) {
      this.document.cookie = `${name}=; path=${this.site.pathname}; max-age=0`;
    }
  }
}

/** Nothing until the frame is ready, or if it did not load. Then the visit does not count, and nothing else happens. */
function findGtag(frame: HTMLIFrameElement): AnalyticsWindow['gtag'] {
  try {
    const view: AnalyticsWindow | null = frame.contentWindow;
    return view?.gtag;
  } catch {
    // The browser shows its own page for the error, which the site must not look into.
    return undefined;
  }
}
