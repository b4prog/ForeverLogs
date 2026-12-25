import { TestBed } from '@angular/core/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { saveLog } from './log-database';
import { LogLibrary } from './log-library';
import { LogList } from './log-list';
import type { FightSummary, StoredLog } from './stored-log';

describe('LogList', () => {
  function storedLog(day: number, storedSize: number, fights: Partial<FightSummary>[]): StoredLog {
    return {
      startTime: new Date(2026, 11, day, 20, 59).getTime(),
      fileName: 'WoWCombatLog.txt',
      fileSize: 1000,
      storedSize,
      fights: fights as FightSummary[],
    };
  }

  const barrowDeeps = storedLog(14, 2_060_000, [
    { instanceName: 'The Barrow Deeps', result: 'kill' },
  ]);
  const twoRaids = storedLog(17, 5_370_000, [
    { instanceName: 'Hyjal Summit', result: 'wipe' },
    { instanceName: 'Hyjal Summit', result: 'kill' },
    { instanceName: 'The Barrow Deeps', result: 'unfinished' },
  ]);

  async function render() {
    const fixture = TestBed.createComponent(LogList);
    await fixture.whenStable();
    const list = fixture.nativeElement as HTMLElement;
    return {
      text: () => list.textContent,
      rows: () =>
        [...list.querySelectorAll('li')].map((row) =>
          [...row.children].map((element) => element.textContent),
        ),
      async reload() {
        TestBed.inject(LogLibrary).reload();
        await fixture.whenStable();
      },
    };
  }

  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists the stored logs, the newest first', async () => {
    await saveLog(barrowDeeps, []);
    await saveLog(twoRaids, []);
    const list = await render();
    expect(list.rows()).toEqual([
      ['Hyjal Summit, The Barrow Deeps', 'December 17, 2026 at 20:59', '3 tries, 1 kill'],
      ['The Barrow Deeps', 'December 14, 2026 at 20:59', '1 try, 1 kill'],
    ]);
    expect(list.text()).toContain('where they take 8 MB');
  });

  it('shows a log as soon as it is imported', async () => {
    const list = await render();
    expect(list.text()).toBe('');
    await saveLog(barrowDeeps, []);
    await list.reload();
    expect(list.rows()).toHaveLength(1);
  });

  it('names a raid that the log does not name', async () => {
    await saveLog(storedLog(14, 0, [{ result: 'wipe' }]), []);
    const list = await render();
    expect(list.rows()).toEqual([['Unknown raid', 'December 14, 2026 at 20:59', '1 try, 0 kills']]);
  });

  it('stays empty when the browser blocks storage', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const list = await render();
    expect(list.text()).toBe('');
  });
});
