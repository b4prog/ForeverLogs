import { PlatformLocation } from '@angular/common';
import { MOCK_PLATFORM_LOCATION_CONFIG } from '@angular/common/testing';
import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { version } from '../../package.json';
import { App } from './app';
import { appConfig } from './app.config';

describe('App', () => {
  /** Opens an address of the published site, as the browser does when the visitor refreshes it. */
  async function open(hash: string) {
    const startUrl = `https://b4prog.github.io/ForeverLogs/${hash}`;
    TestBed.configureTestingModule({
      providers: [
        appConfig.providers,
        { provide: MOCK_PLATFORM_LOCATION_CONFIG, useValue: { startUrl } },
      ],
    });
    const fixture = TestBed.createComponent(App);
    TestBed.inject(Router).initialNavigation();
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const links = [...page.querySelectorAll<HTMLAnchorElement>('nav a')];
    return {
      main: page.querySelector('main'),
      links,
      release: page.querySelector<HTMLAnchorElement>('header a[href*="/releases/"]'),
      heading: () => page.querySelector('main h1')?.textContent,
      skipHeader: () => page.querySelector('button')?.click(),
      currentLinks: () =>
        links.filter((link) => link.ariaCurrent === 'page').map((link) => link.textContent),
      async follow(name: string) {
        links.find((link) => link.textContent === name)?.click();
        await fixture.whenStable();
      },
    };
  }

  it('opens the home page at the address of the site', async () => {
    const app = await open('');
    expect(app.heading()).toBe('World of Warcraft Forever raid logs');
    expect(app.currentLinks()).toEqual(['Home']);
    expect(TestBed.inject(Title).getTitle()).toBe(
      'ForeverLogs - WoW Forever raid log analyzer, no upload',
    );
  });

  it('opens the page named after the #, so that a refresh works on GitHub Pages', async () => {
    const app = await open('#/guide');
    expect(app.heading()).toBe('Record a combat log');
    expect(app.currentLinks()).toEqual(['Guide']);
    expect(TestBed.inject(Title).getTitle()).toBe('Record a combat log - ForeverLogs');
  });

  it('gives each page an address after the #', async () => {
    const app = await open('');
    expect(app.links.map((link) => link.getAttribute('href'))).toEqual(['#/', '#/guide']);
    await app.follow('Guide');
    expect(TestBed.inject(PlatformLocation).hash).toBe('#/guide');
  });

  it('has a link to the release notes of its version', async () => {
    const { release } = await open('');
    expect(release?.textContent).toBe(`Release notes of v${version}`);
    expect(release?.href).toBe(`https://github.com/b4prog/ForeverLogs/releases/tag/v${version}`);
  });

  it('opens a log at the address that has the start of its recording', async () => {
    const app = await open('#/logs/1');
    // jsdom does not have the database that the logs are in.
    expect(app.heading()).toBe('This log could not be opened');
    expect(app.currentLinks()).toEqual([]);
    expect(TestBed.inject(Title).getTitle()).toBe('Raid log - ForeverLogs');
  });

  it('explains that an address has no page', async () => {
    const app = await open('#/no-such-page');
    expect(app.heading()).toBe('Page not found');
    expect(app.currentLinks()).toEqual([]);
  });

  it('explains that a page did not load, and tries again when the visitor does', async () => {
    const app = await open('');
    const router = TestBed.inject(Router);
    const report = vi.spyOn(TestBed.inject(ErrorHandler), 'handleError').mockReturnValue();
    const problem = new TypeError('Failed to fetch dynamically imported module');
    const { config } = router;
    const offline = { path: 'guide', loadComponent: () => Promise.reject(problem) };
    router.resetConfig([offline, ...config]);
    await app.follow('Guide');
    expect(app.heading()).toBe('This page could not be loaded');
    expect(document.activeElement).toBe(app.main);
    expect(report).toHaveBeenCalledWith(problem);
    // A reload opens the page that the visitor wanted.
    expect(TestBed.inject(PlatformLocation).hash).toBe('#/guide');
    router.resetConfig(config);
    await app.follow('Guide');
    expect(app.heading()).toBe('Record a combat log');
  });

  it('leads past the header', async () => {
    const app = await open('');
    app.skipHeader();
    expect(document.activeElement).toBe(app.main);
  });

  it('moves the focus to a page opened from a link, but not to the first page', async () => {
    const app = await open('');
    expect(document.activeElement).toBe(document.body);
    await app.follow('Guide');
    expect(app.heading()).toBe('Record a combat log');
    expect(document.activeElement).toBe(app.main);
  });
});
