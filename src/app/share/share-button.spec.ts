import { TestBed } from '@angular/core/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { packFight } from '../combat-log/pack-fight';
import { at, KILL, START } from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { saveLog } from '../library/log-database';
import { findTries, summarize, type Try } from '../library/stored-log';
import { ShareButton } from './share-button';
import { watchSaves } from '../../testing/watch-saves';

describe('ShareButton', () => {
  const kill = readFight(at(0, 'ZONE_CHANGE,3052,"The Deeps",243'), at(300, START), at(365, KILL));
  const fights = [summarize(kill.fight)];
  const log = { startTime: new Date(2026, 11, 24, 20).getTime(), fileSize: 1, fights };
  const [only] = findTries(fights, 0);
  /** Almost as large as the real one. */
  const viewer = `${' '.repeat(740_000)}<!-- The log goes here. -->`;

  async function render(shared?: Try, shown = log) {
    const fixture = TestBed.createComponent(ShareButton);
    fixture.componentRef.setInput('log', shown);
    fixture.componentRef.setInput('only', shared);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const text = (parent: Element | null) => parent?.textContent.replace(/\s+/g, ' ').trim();
    const dialog = () => element.querySelector('dialog[open]');
    const click = (name: string) => {
      const buttons = [...element.querySelectorAll('button')];
      buttons.find((button) => text(button) === name)?.click();
    };
    return {
      question: () => text(dialog()),
      status: () => text(dialog()?.querySelector('[role=status]') ?? null),
      alert: () => text(dialog()?.querySelector('[role=alert]') ?? null),
      buttons: () => [...(dialog()?.querySelectorAll('button') ?? [])].map(text),
      /** Whether the last button works. */
      isReady: () => dialog()?.querySelector('.button')?.getAttribute('aria-disabled') === 'false',
      /** Clicks on a button, and does not wait for what follows. */
      start: (name: string) => {
        click(name);
        fixture.detectChanges();
      },
      click: async (name: string) => {
        click(name);
        await fixture.whenStable();
      },
    };
  }

  /** Answers the question of the browser for the viewer with each of these, one after the other. */
  function serve(...answers: (string | Error)[]) {
    const load = vi.fn(() => {
      const answer = answers.length > 1 ? answers.shift() : answers[0];
      return answer instanceof Error
        ? Promise.reject(answer)
        : Promise.resolve(new Response(answer));
    });
    vi.stubGlobal('fetch', load);
    return load;
  }

  beforeEach(async () => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
    await saveLog(log, [await packFight(kill)]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    ['log', undefined, 'each fight'],
    ['try', only, 'this fight'],
  ])('tells what the file of a %s has before it saves one', async (what, shared, which) => {
    const load = serve(viewer);
    const button = await render(shared);
    expect(button.question()).toBeUndefined();
    expect(load).not.toHaveBeenCalled();
    await button.click(`Share this ${what}`);
    expect(button.question()).toContain(
      `Share this ${what} You get a file that shows this ${what} in any browser, even offline. ` +
        `It has what the game recorded in ${which}, with the character names of everyone in the raid.`,
    );
  });

  it('saves the file once it is ready, and closes', async () => {
    serve(viewer);
    const { saved } = watchSaves();
    const button = await render(only);
    button.start('Share this try');
    expect(button.status()).toBe('Preparing the file…');
    expect(button.isReady()).toBe(false);
    button.start('Save file');
    expect(saved).toEqual([]);
    await button.click('');
    expect(button.status()).toMatch(/^The file is ready: 0\.7 MB\.$/);
    expect(button.isReady()).toBe(true);
    await button.click('Save file');
    expect(saved).toEqual(['ForeverLogs-2026-12-24-Frost-Warden-kill.html']);
    expect(button.question()).toBeUndefined();
  });

  it('saves nothing if the visitor cancels, and makes a new file the next time', async () => {
    const load = serve(viewer);
    const { saved } = watchSaves();
    const button = await render();
    await button.click('Share this log');
    await button.click('Cancel');
    expect(button.question()).toBeUndefined();
    expect(saved).toEqual([]);
    await button.click('Share this log');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('shares the log as the browser has it, not an older version that this tab still shows', async () => {
    serve(viewer);
    const { saved } = watchSaves();
    // Another tab imported the rest of the recording after this one had listed the logs.
    const unfinished = fights.map((fight) => ({ ...fight, result: 'unfinished' as const }));
    const [shown] = findTries(unfinished, 0);
    const button = await render(shown, { ...log, fileSize: 0, fights: unfinished });
    await button.click('Share this try');
    await button.click('Save file');
    expect(saved).toEqual(['ForeverLogs-2026-12-24-Frost-Warden-kill.html']);
  });

  it('explains that there is no connection, and tries again when the visitor does', async () => {
    serve(new TypeError('Failed to fetch'), new TypeError('Failed to fetch'), viewer);
    const { saved } = watchSaves();
    const button = await render();
    await button.click('Share this log');
    expect(button.alert()).toContain('The file could not be made. Check your internet connection');
    expect(button.buttons()).toEqual(['Cancel', 'Try again']);
    button.start('Try again');
    expect(button.alert()).toBeUndefined();
    expect(button.status()).toBe('Preparing the file…');
    await button.click('');
    expect(button.alert()).toContain('The file could not be made.');
    await button.click('Try again');
    expect(button.buttons()).toEqual(['Cancel', 'Save file']);
    expect(saved).toEqual([]);
    await button.click('Save file');
    expect(saved).toEqual(['ForeverLogs-2026-12-24-The-Deeps.html']);
  });
});
