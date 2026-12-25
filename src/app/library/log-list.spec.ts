import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { listLogs, saveLog } from './log-database';
import { LogLibrary } from './log-library';
import { LogList } from './log-list';
import type { FightSummary, StoredLog } from './stored-log';

// jsdom does not have these methods.
Object.assign(HTMLDialogElement.prototype, {
  showModal(this: HTMLDialogElement) {
    this.open = true;
  },
  close(this: HTMLDialogElement) {
    this.open = false;
  },
});

describe('LogList', () => {
  function storedLog(day: number, storedSize: number, fights: Partial<FightSummary>[]): StoredLog {
    return {
      startTime: new Date(2026, 11, day, 20, 59).getTime(),
      fileName: `WoWCombatLog-12${day.toString()}26_205900.txt`,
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
  const hyjalSummit = storedLog(20, 4_000_000, [{ instanceName: 'Hyjal Summit', result: 'wipe' }]);

  async function render() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(LogList);
    const noneLeft = vi.fn();
    fixture.componentInstance.noneLeft.subscribe(noneLeft);
    await fixture.whenStable();
    const list = fixture.nativeElement as HTMLElement;
    const texts = (selector: string, parent: Element = list) =>
      [...parent.querySelectorAll(selector)].map((element) => element.textContent.trim());
    const dialog = () => list.querySelector<HTMLDialogElement>('dialog[open]');
    return {
      noneLeft,
      text: () => list.textContent,
      rows: () => [...list.querySelectorAll('li')].map((row) => texts('h3, li > p > span', row)),
      links: () => [...list.querySelectorAll('h3 a')].map((link) => link.getAttribute('href')),
      status: () => texts('[role=status]')[0],
      question: () => dialog()?.textContent.replace(/\s+/g, ' ').trim(),
      async reload() {
        TestBed.inject(LogLibrary).reload();
        await fixture.whenStable();
      },
      async askToDelete({ startTime }: StoredLog) {
        const link = list.querySelector(`a[href="/logs/${startTime.toString()}"]`);
        link?.closest('li')?.querySelector('button')?.click();
        await fixture.whenStable();
      },
      /** Uses a button of the dialog, then waits for what it is expected to do. */
      async answer(name: string, expected: () => void) {
        const buttons = [...(dialog()?.querySelectorAll('button') ?? [])];
        buttons.find((button) => button.textContent === name)?.click();
        await vi.waitFor(expected);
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

  it('has a link to each log', async () => {
    await saveLog(barrowDeeps, []);
    await saveLog(twoRaids, []);
    const list = await render();
    const addresses = [twoRaids, barrowDeeps].map((log) => `/logs/${log.startTime.toString()}`);
    expect(list.links()).toEqual(addresses);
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

  it('does not hide that the browser does not let the site read the logs', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const list = await render();
    expect(list.text()).toContain('Your browser does not let this site read stored logs.');
  });

  describe('when the visitor deletes a log', () => {
    it('asks first, and names the file that brings the log back', async () => {
      await saveLog(barrowDeeps, []);
      const list = await render();
      expect(list.question()).toBeUndefined();
      await list.askToDelete(barrowDeeps);
      expect(list.question()).toContain('The Barrow Deeps, December 14, 2026 at 20:59');
      expect(list.question()).toContain('WoWCombatLog-121426_205900.txt');
    });

    it('keeps the log if the visitor cancels', async () => {
      await saveLog(barrowDeeps, []);
      const list = await render();
      await list.askToDelete(barrowDeeps);
      await list.answer('Cancel', () => {
        expect(list.question()).toBeUndefined();
      });
      expect(list.rows()).toHaveLength(1);
      expect(await listLogs()).toEqual([barrowDeeps]);
    });

    it('deletes that log only, and tells screen readers', async () => {
      await saveLog(barrowDeeps, []);
      await saveLog(twoRaids, []);
      const list = await render();
      await list.askToDelete(twoRaids);
      await list.answer('Delete', () => {
        expect(list.rows()).toHaveLength(1);
      });
      expect(list.status()).toBe(
        'Deleted Hyjal Summit, The Barrow Deeps, December 17, 2026 at 20:59',
      );
      expect(await listLogs()).toEqual([barrowDeeps]);
    });

    it('tells screen readers again if the visitor imports the log, then deletes it again', async () => {
      const list = await render();
      for (const time of ['first', 'second']) {
        await saveLog(barrowDeeps, []);
        await list.reload();
        expect(list.status(), time).toBe('');
        await list.askToDelete(barrowDeeps);
        await list.answer('Delete', () => {
          expect(list.rows()).toHaveLength(0);
        });
        expect(list.status(), time).toBe('Deleted The Barrow Deeps, December 14, 2026 at 20:59');
      }
    });

    it('moves the focus to the next log, and tells when there is none left', async () => {
      await saveLog(barrowDeeps, []);
      await saveLog(twoRaids, []);
      await saveLog(hyjalSummit, []);
      const list = await render();
      const deleteAndFindFocus = async (log: StoredLog, left: number) => {
        await list.askToDelete(log);
        await list.answer('Delete', () => {
          expect(list.rows()).toHaveLength(left);
        });
        return document.activeElement;
      };
      const next = await deleteAndFindFocus(twoRaids, 2);
      expect(next?.textContent.trim()).toBe('Delete The Barrow Deeps, December 14, 2026 at 20:59');
      const previous = await deleteAndFindFocus(barrowDeeps, 1);
      expect(previous?.textContent.trim()).toBe('Delete Hyjal Summit, December 20, 2026 at 20:59');
      expect(list.noneLeft).not.toHaveBeenCalled();
      await deleteAndFindFocus(hyjalSummit, 0);
      expect(list.noneLeft).toHaveBeenCalledOnce();
    });

    it('explains that the browser did not delete the log, until the visitor tries again', async () => {
      const failure = 'Your browser could not delete this log.';
      await saveLog(barrowDeeps, []);
      const list = await render();
      await list.askToDelete(barrowDeeps);
      expect(list.question()).not.toContain(failure);
      vi.stubGlobal('indexedDB', undefined);
      await list.answer('Delete', () => {
        expect(list.question()).toContain(failure);
      });
      expect(list.rows()).toHaveLength(1);
      await list.askToDelete(barrowDeeps);
      expect(list.question()).not.toContain(failure);
    });
  });
});
