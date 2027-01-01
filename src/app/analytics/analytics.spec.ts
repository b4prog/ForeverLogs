import { MOCK_PLATFORM_LOCATION_CONFIG } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { App } from '../app';
import { appConfig } from '../app.config';
import { routes } from '../app.routes';
import { MEASUREMENT_ID } from './google-analytics';

const ID = 'G-INVENTED';
const STORAGE_KEY = 'foreverlogs.analytics';

/** As in the address of a real fight, after the visitor chose a player. */
const FIGHT = '/logs/1798142400000/2?player=Player-1-0000000A&ability=Frostbolt';

describe('Analytics', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.querySelectorAll('iframe').forEach((frame) => {
      frame.remove();
    });
    localStorage.clear();
  });

  /** Starts the site at a page, with an answer from an earlier visit if there is one. */
  async function open({ id = ID, answer = '', url = '/' } = {}) {
    if (answer) {
      localStorage.setItem(STORAGE_KEY, answer);
    }
    const startUrl = `https://b4prog.github.io/ForeverLogs/#${url}`;
    TestBed.configureTestingModule({
      providers: [
        appConfig.providers,
        { provide: MOCK_PLATFORM_LOCATION_CONFIG, useValue: { startUrl } },
        { provide: MEASUREMENT_ID, useValue: id },
      ],
    });
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    router.initialNavigation();
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const commands: unknown[][] = [];
    const findFrame = () => document.querySelector('iframe');
    return {
      commands,
      findFrame,
      question: () => page.querySelector('app-consent-question section'),
      main: page.querySelector('main'),
      status: () => page.querySelector('app-consent-setting [role=status]')?.textContent.trim(),
      hasSetting: () => page.querySelector('app-consent-setting h2') !== null,
      /** The names of the pages that Google Analytics got. */
      counted: () =>
        commands
          .filter(([command, name]) => command === 'event' && name === 'page_view')
          .map(([, , view]) => (view as { page_title: string }).page_title),
      /** Does what the browser does once it has read `analytics.html`. jsdom leaves the frame empty. */
      readFrame() {
        const frame = findFrame();
        frame?.contentDocument?.replaceChildren(document.createElement('html'));
        frame?.contentDocument?.documentElement.append(document.createElement('head'));
        Object.assign(frame?.contentWindow ?? {}, {
          gtag: (...command: unknown[]) => commands.push(command),
        });
      },
      loadFrame() {
        this.readFrame();
        findFrame()?.dispatchEvent(new Event('load'));
      },
      async press(name: string) {
        const buttons = [...page.querySelectorAll('button')];
        buttons.find((button) => button.textContent.trim() === name)?.click();
        await fixture.whenStable();
      },
      async goTo(address: string) {
        await router.navigateByUrl(address);
        await fixture.whenStable();
      },
      /** Answers in another tab. */
      async answerElsewhere(other: string) {
        localStorage.setItem(STORAGE_KEY, other);
        window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }));
        await fixture.whenStable();
      },
    };
  }

  it('asks first, and does not contact Google before the visitor answers', async () => {
    const site = await open();
    await site.goTo('/guide');
    expect(site.question()).not.toBeNull();
    expect(site.status()).toBe('Your visits are not counted.');
    expect(site.findFrame()).toBeNull();
  });

  it('names who gets the visits and why, and leads to the rest', async () => {
    const site = await open();
    expect(site.question()?.textContent).toContain(
      'cookies for analytics reasons (Google Analytics)',
    );
    expect(site.question()?.querySelector('a')?.hash).toBe('#/guide#cookies');
  });

  it('does not let search engines quote the question', async () => {
    const site = await open();
    expect(site.question()?.hasAttribute('data-nosnippet')).toBe(true);
  });

  it('counts the guide once, also if the visitor jumps to a part of it', async () => {
    const site = await open({ answer: 'allowed', url: '/guide' });
    site.loadFrame();
    await site.goTo('/guide#cookies');
    expect(site.counted()).toEqual(['guide']);
  });

  it('counts nothing after a no, and does not ask again', async () => {
    const site = await open();
    await site.press('Decline');
    expect(site.question()).toBeNull();
    expect(document.activeElement).toBe(site.main);
    expect(localStorage.getItem(STORAGE_KEY)).toBe('declined');
    await site.goTo('/guide');
    expect(site.findFrame()).toBeNull();
  });

  it('counts the open page after a yes, and loads the script of Google in the frame', async () => {
    const site = await open();
    await site.press('Allow');
    expect(site.question()).toBeNull();
    expect(document.activeElement).toBe(site.main);
    expect(localStorage.getItem(STORAGE_KEY)).toBe('allowed');
    expect(site.findFrame()?.hidden).toBe(true);
    site.loadFrame();
    expect(site.counted()).toEqual(['home']);
    const scripts = site.findFrame()?.contentDocument?.querySelectorAll('script') ?? [];
    const addresses = [...scripts].map(({ src }) => src);
    expect(addresses).toEqual([`https://www.googletagmanager.com/gtag/js?id=${ID}`]);
    expect(document.querySelector('script[src*="google"]')).toBeNull();
  });

  it('forbids Google to use the visits for ads, and to report pages on its own', async () => {
    const site = await open({ answer: 'allowed' });
    site.loadFrame();
    // Google ignores the settings if they come after `js`.
    expect(site.commands.map(([command]) => command)).toEqual(['consent', 'set', 'js', 'event']);
    const [consent, settings] = site.commands;
    expect(consent).toEqual([
      'consent',
      'default',
      {
        analytics_storage: 'granted',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      },
    ]);
    expect(settings).toEqual([
      'set',
      expect.objectContaining({
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        cookie_prefix: 'foreverlogs',
        cookie_domain: 'none',
        cookie_path: '/',
      }),
    ]);
  });

  it('counts each page once, whatever the visitor chooses there, and those from before the frame', async () => {
    const site = await open({ answer: 'allowed' });
    expect(site.question()).toBeNull();
    await site.goTo('/guide');
    site.loadFrame();
    await site.goTo('/logs/1798142400000/1');
    await site.goTo(FIGHT);
    await site.goTo(`${FIGHT}&from=17`);
    await site.goTo('/logs/1798142400000');
    expect(site.counted()).toEqual(['home', 'guide', 'fight', 'fight', 'log']);
  });

  it('sends no page before the settings, also if the visitor is faster than the frame', async () => {
    const site = await open({ answer: 'allowed' });
    site.readFrame();
    await site.goTo('/guide');
    expect(site.commands).toEqual([]);
    site.loadFrame();
    const names = site.commands.map(([command]) => command);
    expect(names).toEqual(['consent', 'set', 'js', 'event', 'event']);
    expect(site.counted()).toEqual(['home', 'guide']);
  });

  it.each([
    ['https://www.example.com/raids/42?player=Ilvara#deaths', 'https://www.example.com/'],
    ['android-app://com.example.chat/', 'android-app://com.example.chat/'],
    ['', ''],
    ['no address', ''],
  ])('tells Google only the site that the visitor came from: %s', async (referrer, sent) => {
    vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer);
    const site = await open({ answer: 'allowed' });
    site.loadFrame();
    expect(site.commands.at(-1)?.at(-1)).toHaveProperty('page_referrer', sent);
  });

  it('tells Google nothing about a log', async () => {
    const site = await open({ answer: 'allowed', url: FIGHT });
    site.loadFrame();
    expect(site.counted()).toEqual(['fight']);
    const sent = JSON.stringify(site.commands);
    expect(sent).not.toMatch(/Player|Frostbolt|1798142400000/);
    expect(site.findFrame()?.src).toMatch(/\/analytics\.html$/);
  });

  it('stops and deletes the cookies when the visitor takes the yes back', async () => {
    const site = await open({ answer: 'allowed', url: '/guide' });
    site.loadFrame();
    const view = site.findFrame()?.contentWindow;
    document.cookie = 'foreverlogs_ga=1; path=/';
    document.cookie = 'other_site=1; path=/';
    expect(site.status()).toBe('Your visits are counted.');
    await site.press('Stop counting my visits');
    expect(site.status()).toBe('Your visits are not counted.');
    expect(site.findFrame()).toBeNull();
    expect(view).toHaveProperty([`ga-disable-${ID}`], true);
    expect(document.cookie).toBe('other_site=1');
    await site.press('Allow counting my visits');
    site.loadFrame();
    expect(site.counted()).toEqual(['guide', 'guide']);
  });

  it('follows the answer from another tab', async () => {
    const site = await open({ answer: 'allowed' });
    site.loadFrame();
    await site.answerElsewhere('declined');
    expect(site.findFrame()).toBeNull();
    await site.goTo('/guide');
    expect(site.counted()).toEqual(['home']);
  });

  it('keeps a no that the browser cannot store, also when another tab stores something else', async () => {
    const site = await open({ answer: 'allowed', url: '/guide' });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The storage is full', 'QuotaExceededError');
    });
    await site.press('Stop counting my visits');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    vi.spyOn(Storage.prototype, 'getItem').mockReturnValue('allowed');
    window.dispatchEvent(new StorageEvent('storage', { key: 'foreverlogs.theme' }));
    await site.goTo('/');
    expect(site.findFrame()).toBeNull();
  });

  it('keeps working if the frame did not load', async () => {
    const site = await open({ answer: 'allowed' });
    site.findFrame()?.dispatchEvent(new Event('load'));
    await site.goTo('/guide');
    expect(site.commands).toEqual([]);
    expect(site.status()).toBe('Your visits are counted.');
  });

  it('neither asks nor counts without a measurement ID', async () => {
    const site = await open({ id: '', answer: 'allowed', url: '/guide' });
    expect(site.question()).toBeNull();
    expect(site.hasSetting()).toBe(false);
    expect(site.findFrame()).toBeNull();
  });

  it('has no part of an address in the name of a page', () => {
    const names = routes.map(({ data }) => data.countedAs);
    expect(names.filter((name) => !/^[a-z-]+$/.test(name))).toEqual([]);
    expect(new Set(names).size).toBe(routes.length);
  });
});
