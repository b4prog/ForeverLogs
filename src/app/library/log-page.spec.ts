import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import type { Boss } from '../combat-log/fight';
import { saveLog } from './log-database';
import { LogPage } from './log-page';
import { LOG_SOURCE, type LogSource } from './log-source';
import type { FightSummary } from './stored-log';

describe('LogPage', () => {
  const startTime = new Date(2026, 11, 17, 20, 59).getTime();
  const frostWarden = { encounterId: 1, name: 'Frost Warden' };
  const iceQueen = { encounterId: 2, name: 'Ice Queen' };

  /** A try that starts a number of minutes after 21:00 and takes a number of seconds. */
  function fight(minute: number, seconds: number, summary: Partial<FightSummary>): FightSummary {
    const start = new Date(2026, 11, 17, 21, minute).getTime();
    const raid = { instanceId: 3052, instanceName: 'The Deeps', difficultyId: 243, groupSize: 10 };
    return {
      ...raid,
      ...frostWarden,
      startTime: start,
      endTime: start + seconds * 1000,
      result: 'wipe',
      bosses: [],
      ...summary,
    };
  }

  function boss(health: number, name = 'Frost Warden'): Boss {
    return { guid: name, name, health, maxHealth: 10_000 };
  }

  async function render(address = startTime.toString(), source?: LogSource) {
    const shared = source ? [{ provide: LOG_SOURCE, useValue: source }] : [];
    TestBed.configureTestingModule({ providers: [provideRouter([]), ...shared] });
    const fixture = TestBed.createComponent(LogPage);
    fixture.componentRef.setInput('startTime', address);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const texts = (parent: ParentNode, selector: string) =>
      [...parent.querySelectorAll(selector)].map((element) => element.textContent.trim());
    const textBeforeLoading = page.textContent;
    await fixture.whenStable();
    return {
      textBeforeLoading,
      heading: page.querySelector('h1')?.textContent,
      lead: page.querySelector('.lead')?.textContent.trim(),
      link: page.querySelector('a'),
      tryLinks: [...page.querySelectorAll('li a')].map((link) => {
        const heading = page.querySelector(`#${link.getAttribute('aria-describedby') ?? ''}`);
        return [heading?.textContent, link.textContent.trim(), link.getAttribute('href')];
      }),
      /** What is above the heading. */
      top: texts(page, '.top > a, app-share-button > button'),
      encounters: texts(page, 'h2:not(dialog *)'),
      /** What each row says, for each encounter. */
      tries: [...page.querySelectorAll('ol')].map((list) =>
        [...list.querySelectorAll('li')].map((row) => texts(row, 'a, span:not(:has(span))')),
      ),
    };
  }

  async function store(...fights: FightSummary[]) {
    const log = { startTime, fileSize: 1, fights };
    await saveLog(log, []);
  }

  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists the tries at each boss, in the order of the night', async () => {
    await store(
      fight(5, 125, { bosses: [boss(4200)] }),
      fight(14, 24, { ...iceQueen, bosses: [boss(8400)] }),
      fight(20, 301, { result: 'kill', bosses: [boss(0)] }),
      fight(31, 60, { ...iceQueen, result: 'unfinished', bosses: [boss(1700)] }),
    );
    const page = await render();
    expect(page.heading).toBe('The Deeps');
    expect(page.lead).toBe('December 17, 2026 at 20:59 · 4 tries, 1 kill');
    expect(page.encounters).toEqual(['Frost Warden', 'Ice Queen']);
    expect(page.tries).toEqual([
      [
        ['Try 1', '21:05', '2 min 5 s', 'Wipe', '42% left'],
        ['Kill', '21:20', '5 min 1 s'],
      ],
      [
        ['Try 1', '21:14', '24 s', 'Wipe', '84% left'],
        ['Try 2', '21:31', '1 min 0 s', 'Unfinished', '17% left'],
      ],
    ]);
  });

  it('only numbers the kills of a boss if there are several', async () => {
    await store(
      fight(5, 301, { result: 'kill' }),
      fight(14, 24, {}),
      fight(20, 125, { ...iceQueen, result: 'kill' }),
      fight(31, 290, { result: 'kill' }),
    );
    const page = await render();
    expect(page.tryLinks.map(([boss, name]) => `${boss ?? ''}: ${name ?? ''}`)).toEqual([
      'Frost Warden: Kill 1',
      'Frost Warden: Try 2',
      'Frost Warden: Kill 2',
      'Ice Queen: Kill',
    ]);
  });

  it('opens a try by its position in the log', async () => {
    await store(fight(5, 125, {}), fight(14, 24, iceQueen), fight(20, 301, {}));
    const page = await render();
    const address = `/logs/${startTime.toString()}`;
    expect(page.tryLinks).toEqual([
      ['Frost Warden', 'Try 1', `${address}/0`],
      ['Frost Warden', 'Try 2', `${address}/2`],
      ['Ice Queen', 'Try 1', `${address}/1`],
    ]);
  });

  it.each([
    [
      'names each boss when there are several',
      [boss(1400), boss(0, 'Ice Queen')],
      ['Frost Warden 14% left', 'Ice Queen 0% left'],
    ],
    ['does not take a boss that was almost dead for a dead one', [boss(42)], ['0.42% left']],
    ['tells that the raid did not hurt any boss', [], ['No boss was hurt']],
  ])('%s', async (_, bosses, health) => {
    await store(fight(5, 125, { bosses }));
    const page = await render();
    expect(page.tries).toEqual([[['Try 1', '21:05', '2 min 5 s', 'Wipe', ...health]]]);
  });

  it('leads back to the other logs, and shares this one', async () => {
    await store(fight(5, 125, {}));
    const page = await render();
    expect(page.top).toEqual(['Back to your logs', 'Share this log']);
  });

  it('does neither in a file that somebody shared', async () => {
    const log = { startTime, fileSize: 1, fights: [fight(5, 125, {})] };
    const page = await render(startTime.toString(), {
      isSharedFile: true,
      listLogs: () => Promise.resolve([log]),
      openFight: () => Promise.reject(new Error('Nobody opens a try here')),
    });
    expect(page.heading).toBe('The Deeps');
    expect(page.top).toEqual([]);
    expect(page.tries).toEqual([[['Try 1', '21:05', '2 min 5 s', 'Wipe', 'No boss was hurt']]]);
  });

  it('names the log in the title of the browser tab', async () => {
    await store(fight(5, 125, {}));
    await render();
    const title = TestBed.inject(Title).getTitle();
    expect(title).toBe('The Deeps, December 17, 2026 at 20:59 - ForeverLogs');
  });

  it('does not say that a log is missing if the browser does not let the site read it', async () => {
    await store(fight(5, 125, {}));
    vi.stubGlobal('indexedDB', undefined);
    const page = await render();
    expect(page.textBeforeLoading).toBe('');
    expect(page.heading).toBe('This log could not be opened');
    expect(page.lead).toContain('Your browser does not let this site read stored logs.');
  });

  it.each(['1', 'last-night'])(
    'explains that the browser does not have the log %s',
    async (address) => {
      await store(fight(5, 125, {}));
      const page = await render(address);
      expect(page.textBeforeLoading).toBe('');
      expect(page.heading).toBe('Log not found');
      expect(page.link?.getAttribute('href')).toBe('/');
    },
  );
});
