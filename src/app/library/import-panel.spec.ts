import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { ImportPanel } from './import-panel';
import type { ImportState } from './import-state';
import { LogChoices } from './log-choices';
import { saveLog } from './log-database';
import { LogLibrary } from './log-library';
import type { StoredLog } from './stored-log';

/** Stands for the worker, which the tests make answer. */
class FakeWorker {
  onmessage?: (event: { data: ImportState }) => void;
  onerror?: () => void;
  readonly files: File[] = [];
  isStopped = false;

  constructor() {
    workers.push(this);
  }

  postMessage(file: File): void {
    this.files.push(file);
  }

  terminate(): void {
    this.isStopped = true;
  }
}

let workers: FakeWorker[] = [];

describe('ImportPanel', () => {
  const monday = new File([], 'monday.txt');
  const tuesday = new File([], 'tuesday.txt');
  const wednesday = new File([], 'wednesday.txt');
  /** Browsers give a folder that the visitor drops as a file. */
  const folder = new File([], 'Logs');
  const persist = vi.fn(() => Promise.resolve(true));

  const log = {
    startTime: 1000,
    fights: [
      { instanceId: 1, encounterId: 2, name: 'Kathris', result: 'wipe' },
      { instanceId: 1, encounterId: 2, name: 'Kathris', result: 'wipe' },
      { instanceId: 1, encounterId: 2, name: 'Kathris', result: 'kill' },
    ],
  } as StoredLog;

  async function render() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ImportPanel);
    await fixture.whenStable();
    const panel = fixture.nativeElement as HTMLElement;
    const input = panel.querySelector('input');
    if (!input) {
      throw new Error('Expected a file input');
    }
    const rows = () => [...panel.querySelectorAll('li')];
    return {
      input,
      /** What the status of each file says, with single spaces. */
      messages: () =>
        rows().map((row) =>
          row.querySelector('[role=status]')?.textContent.trim().replace(/\s+/g, ' '),
        ),
      progress: () => panel.querySelector('progress'),
      links: () => [...panel.querySelectorAll('li a')].map((link) => link.getAttribute('href')),
      async delete(deleted: StoredLog) {
        await TestBed.inject(LogLibrary).delete(deleted);
        await fixture.whenStable();
      },
      async choose(...files: File[]) {
        Object.defineProperty(input, 'files', { value: files, configurable: true });
        input.dispatchEvent(new Event('change'));
        await fixture.whenStable();
      },
      /** Sends a drag event with files to a place outside of the panel, and tells who handled it. */
      async drag(type: 'dragover' | 'drop', files: File[], types = ['Files']) {
        const event = new Event(type, { bubbles: true, cancelable: true });
        const items = files.map((file) => ({
          kind: 'file',
          webkitGetAsEntry: () => ({ isDirectory: file === folder }),
        }));
        Object.assign(event, {
          dataTransfer: { files, items: [{ kind: 'string' }, ...items], types },
        });
        document.body.dispatchEvent(event);
        await fixture.whenStable();
        return { isLeftToBrowser: !event.defaultPrevented };
      },
      async cancel(file: File) {
        const row = rows().find((item) => item.textContent.includes(file.name));
        row?.querySelector('button')?.click();
        await fixture.whenStable();
      },
      /** Sends a new state from the last worker. */
      async answer(state: ImportState) {
        workers.at(-1)?.onmessage?.({ data: state });
        await fixture.whenStable();
      },
      async breakWorker() {
        workers.at(-1)?.onerror?.();
        await fixture.whenStable();
      },
    };
  }

  beforeEach(() => {
    workers = [];
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('navigator', { storage: { persist } });
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('imports the chosen files one after the other, each in its own worker', async () => {
    const panel = await render();
    await panel.choose(monday, tuesday);
    expect(panel.messages()).toEqual(['monday.txt Reading', 'tuesday.txt Waiting']);
    expect(workers).toMatchObject([{ files: [monday], isStopped: false }]);
    await panel.answer({ kind: 'stored', log, skippedFights: 0 });
    expect(panel.messages()).toEqual([
      'monday.txt Imported: 3 tries, 1 kill.',
      'tuesday.txt Reading',
    ]);
    expect(workers).toMatchObject([
      { files: [monday], isStopped: true },
      { files: [tuesday], isStopped: false },
    ]);
  });

  it('shows how much of a file it has read', async () => {
    const panel = await render();
    await panel.choose(monday);
    expect(panel.progress()?.value).toBe(0);
    await panel.answer({ kind: 'reading', progress: 0.4 });
    expect(panel.progress()?.value).toBe(0.4);
    expect(panel.progress()?.ariaLabel).toBe('Reading monday.txt');
    await panel.answer({ kind: 'known', log });
    expect(panel.progress()).toBeNull();
  });

  it.each<[string, ImportState, string]>([
    [
      'some fights were left out',
      { kind: 'stored', log, skippedFights: 1 },
      'Imported: 3 tries, 1 kill. 1 more try was recorded without Advanced Combat Logging and left out.',
    ],
    [
      'the browser already has the log',
      { kind: 'known', log },
      'You already have this log: 3 tries, 1 kill.',
    ],
    [
      'the import failed',
      { kind: 'failed', problem: 'noFights' },
      'There is no boss fight in this log.',
    ],
  ])('tells the visitor when %s', async (_, state, message) => {
    const panel = await render();
    await panel.choose(monday);
    await panel.answer(state);
    expect(panel.messages()).toEqual([`monday.txt ${message}`]);
  });

  it.each<ImportState>([
    { kind: 'stored', log, skippedFights: 0 },
    { kind: 'known', log },
  ])('has a link to a log that is $kind, until the visitor deletes it', async (state) => {
    const panel = await render();
    await panel.choose(monday);
    expect(panel.links()).toEqual([]);
    await saveLog(log, []);
    await panel.answer(state);
    expect(panel.links()).toEqual(['/logs/1000']);
    await panel.delete(log);
    expect(panel.links()).toEqual([]);
  });

  it('goes on with the next file when a worker does not start', async () => {
    const panel = await render();
    await panel.choose(monday, tuesday);
    await panel.breakWorker();
    expect(panel.messages()).toEqual([
      'monday.txt Something went wrong. Reload this page, then choose the file again.',
      'tuesday.txt Reading',
    ]);
  });

  it('stops the import that the visitor cancels, and goes on with the next file', async () => {
    const panel = await render();
    await panel.choose(monday, tuesday);
    const reload = vi.spyOn(TestBed.inject(LogLibrary), 'reload');
    await panel.cancel(monday);
    expect(panel.messages()).toEqual(['tuesday.txt Reading']);
    expect(workers).toMatchObject([
      { files: [monday], isStopped: true },
      { files: [tuesday], isStopped: false },
    ]);
    // The worker may have stored the log before its last message arrived.
    expect(reload).toHaveBeenCalledOnce();
  });

  it('forgets a file that the visitor cancels before its turn', async () => {
    const panel = await render();
    await panel.choose(monday, tuesday, wednesday);
    await panel.cancel(tuesday);
    expect(panel.messages()).toEqual(['monday.txt Reading', 'wednesday.txt Waiting']);
    expect(workers).toMatchObject([{ files: [monday], isStopped: false }]);
  });

  it('moves the focus when the button that had it disappears', async () => {
    const panel = await render();
    await panel.choose(monday);
    await panel.cancel(monday);
    expect(document.activeElement).toBe(panel.input);
  });

  it('replaces the results of the previous imports, but not the files that wait', async () => {
    const panel = await render();
    await panel.choose(monday, tuesday);
    await panel.answer({ kind: 'known', log });
    await panel.choose(wednesday);
    expect(panel.messages()).toEqual(['tuesday.txt Reading', 'wednesday.txt Waiting']);
  });

  it('imports files that the visitor drops anywhere on the page', async () => {
    const panel = await render();
    expect(await panel.drag('dragover', [])).toEqual({ isLeftToBrowser: false });
    expect(await panel.drag('drop', [monday])).toEqual({ isLeftToBrowser: false });
    expect(panel.messages()).toEqual(['monday.txt Reading']);
  });

  it('explains that it needs the logs and not their folder', async () => {
    const panel = await render();
    await panel.drag('drop', [folder, monday]);
    expect(panel.messages()).toEqual([
      'Logs This is a folder. Open it, select the logs in it, then drop them here.',
      'monday.txt Reading',
    ]);
    expect(workers).toMatchObject([{ files: [monday] }]);
  });

  it('shows the logs of all raids and bosses again, because the new one can have any of them', async () => {
    await saveLog(log, []);
    const panel = await render();
    const choices = TestBed.inject(LogChoices);
    choices.chooseRaid('1');
    choices.chooseBoss('2');
    expect([choices.raid()?.id, choices.boss()?.id]).toEqual(['1', '2']);
    await panel.choose(monday);
    expect([choices.raid(), choices.boss()]).toEqual([undefined, undefined]);
  });

  it('leaves the rest of what the visitor drags to the browser', async () => {
    const panel = await render();
    expect(await panel.drag('dragover', [], ['text/plain'])).toEqual({ isLeftToBrowser: true });
    expect(await panel.drag('drop', [], ['text/plain'])).toEqual({ isLeftToBrowser: true });
    expect(panel.messages()).toEqual([]);
  });

  it('asks the browser once to keep the logs, when the visitor chooses a file', async () => {
    const panel = await render();
    expect(persist).not.toHaveBeenCalled();
    await panel.choose(monday);
    await panel.choose(tuesday);
    expect(persist).toHaveBeenCalledOnce();
  });

  it('still imports when the browser blocks storage', async () => {
    persist.mockRejectedValueOnce(new TypeError('Storage is blocked'));
    const panel = await render();
    await panel.choose(monday);
    expect(panel.messages()).toEqual(['monday.txt Reading']);
  });
});
