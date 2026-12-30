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
  function storedLog(day: number, fights: Partial<FightSummary>[]): StoredLog {
    return {
      startTime: new Date(2026, 11, day, 20, 59).getTime(),
      fileSize: 1000,
      fights: fights as FightSummary[],
    };
  }

  const BARROW_DEEPS = { instanceId: 1, instanceName: 'The Barrow Deeps' };
  const HYJAL_SUMMIT = { instanceId: 2, instanceName: 'Hyjal Summit' };
  const ONYXIAS_LAIR = { instanceId: 3, instanceName: 'Onyxia’s Lair' };
  const KATHRIS = { ...BARROW_DEEPS, encounterId: 11, name: 'Kathris' };
  const WINTERCHILL = { ...HYJAL_SUMMIT, encounterId: 21, name: 'Rage Winterchill' };
  const ANETHERON = { ...HYJAL_SUMMIT, encounterId: 22, name: 'Anetheron' };
  const ONYXIA = { ...ONYXIAS_LAIR, encounterId: 31, name: 'Onyxia' };
  const barrowDeeps = storedLog(14, [{ ...KATHRIS, result: 'kill' }]);
  const twoRaids = storedLog(17, [
    { ...WINTERCHILL, result: 'wipe' },
    { ...WINTERCHILL, result: 'kill' },
    { ...KATHRIS, result: 'unfinished' },
  ]);
  const hyjalSummit = storedLog(20, [{ ...ANETHERON, result: 'wipe' }]);
  const onyxiasLair = storedLog(22, [
    { ...ONYXIA, result: 'kill' },
    { ...ONYXIA, result: 'kill' },
  ]);

  async function render() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    let fixture = TestBed.createComponent(LogList);
    const noneLeft = vi.fn();
    fixture.componentInstance.noneLeft.subscribe(noneLeft);
    await fixture.whenStable();
    let list = fixture.nativeElement as HTMLElement;
    const texts = (selector: string, parent: Element = list) =>
      [...parent.querySelectorAll(selector)].map((element) => element.textContent.trim());
    const dialog = () => list.querySelector<HTMLDialogElement>('dialog[open]');
    const labels = () => [...list.querySelectorAll('label')];
    const nameOf = (label: Element) => label.firstChild?.textContent?.trim();
    const optionsOf = (name: string) => [
      ...(labels()
        .find((label) => nameOf(label) === name)
        ?.querySelectorAll('option') ?? []),
    ];
    return {
      noneLeft,
      text: () => list.textContent,
      rows: () => [...list.querySelectorAll('li')].map((row) => texts('h3, li > p > span', row)),
      links: () => [...list.querySelectorAll('h3 a')].map((link) => link.getAttribute('href')),
      status: () => texts('[role=status]')[0],
      question: () => dialog()?.textContent.replace(/\s+/g, ' ').trim(),
      /** What the visitor can choose, such as the raid. */
      choices: () => labels().map(nameOf),
      options: (name: string) => optionsOf(name).map(({ text }) => text),
      chosen: (name: string) => optionsOf(name).find(({ selected }) => selected)?.text,
      /** The raids of each log. */
      raids: () => texts('h3'),
      async choose(name: string, option: string) {
        const wanted = optionsOf(name).find(({ text }) => text === option);
        if (!wanted) {
          throw new Error(`Expected the option ${option}`);
        }
        wanted.selected = true;
        wanted.closest('select')?.dispatchEvent(new Event('change'));
        await fixture.whenStable();
      },
      /** Leaves the page with the list, then opens it again. */
      async reopen() {
        fixture.destroy();
        fixture = TestBed.createComponent(LogList);
        list = fixture.nativeElement as HTMLElement;
        await fixture.whenStable();
      },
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
    await saveLog(storedLog(14, [{ ...KATHRIS, instanceName: undefined, result: 'wipe' }]), []);
    const list = await render();
    expect(list.rows()).toEqual([['Unknown raid', 'December 14, 2026 at 20:59', '1 try, 0 kills']]);
  });

  it('does not hide that the browser does not let the site read the logs', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const list = await render();
    expect(list.text()).toContain('Your browser does not let this site read stored logs.');
  });

  describe('with several logs', () => {
    async function renderAll() {
      for (const log of [barrowDeeps, twoRaids, hyjalSummit, onyxiasLair]) {
        await saveLog(log, []);
      }
      return render();
    }

    it.each([
      ['Newest first', [onyxiasLair, hyjalSummit, twoRaids, barrowDeeps]],
      ['Oldest first', [barrowDeeps, twoRaids, hyjalSummit, onyxiasLair]],
      ['Raid name', [hyjalSummit, twoRaids, onyxiasLair, barrowDeeps]],
      // The newest comes first among those that are equal.
      ['Most tries', [twoRaids, onyxiasLair, hyjalSummit, barrowDeeps]],
      ['Most kills', [onyxiasLair, twoRaids, barrowDeeps, hyjalSummit]],
    ])('sorts them: %s', async (order, logs) => {
      const list = await renderAll();
      expect(list.chosen('Sort by')).toBe('Newest first');
      await list.choose('Sort by', order);
      expect(list.links()).toEqual(logs.map((log) => `/logs/${log.startTime.toString()}`));
    });

    it('only shows those of the raid that the visitor chooses', async () => {
      const list = await renderAll();
      expect(list.options('Raid')).toEqual([
        'All raids',
        'Hyjal Summit',
        'Onyxia’s Lair',
        'The Barrow Deeps',
      ]);
      await list.choose('Raid', 'Hyjal Summit');
      expect(list.raids()).toEqual(['Hyjal Summit', 'Hyjal Summit, The Barrow Deeps']);
      await list.choose('Raid', 'All raids');
      expect(list.rows()).toHaveLength(4);
    });

    it('offers a raid once, whatever the language of the game and even if a log does not name it', async () => {
      await saveLog(storedLog(14, [{ ...ANETHERON, instanceName: 'Sommet d’Hyjal' }]), []);
      await saveLog(storedLog(17, [ANETHERON]), []);
      await saveLog(storedLog(20, [{ ...ANETHERON, instanceName: undefined }, ONYXIA]), []);
      const list = await render();
      expect(list.options('Raid')).toEqual(['All raids', 'Hyjal Summit', 'Onyxia’s Lair']);
    });

    it('only shows those with a try at the boss that the visitor chooses', async () => {
      const list = await renderAll();
      expect(list.choices()).toEqual(['Raid', 'Boss', 'Sort by']);
      expect(list.options('Boss')).toEqual([
        'All bosses',
        'Anetheron',
        'Kathris',
        'Onyxia',
        'Rage Winterchill',
      ]);
      await list.choose('Boss', 'Kathris');
      // The raid killed the boss in one of them, and only tried in the other one.
      expect(list.raids()).toEqual(['Hyjal Summit, The Barrow Deeps', 'The Barrow Deeps']);
      await list.choose('Boss', 'All bosses');
      expect(list.rows()).toHaveLength(4);
    });

    it('only offers the bosses of the chosen raid', async () => {
      const list = await renderAll();
      await list.choose('Raid', 'Hyjal Summit');
      expect(list.options('Boss')).toEqual(['All bosses', 'Anetheron', 'Rage Winterchill']);
      await list.choose('Boss', 'Anetheron');
      expect(list.raids()).toEqual(['Hyjal Summit']);
      await list.choose('Raid', 'Onyxia’s Lair');
      expect(list.options('Boss')).toEqual(['All bosses', 'Onyxia']);
    });

    it('keeps the boss if the visitor chooses its raid, and forgets it for another raid', async () => {
      const list = await renderAll();
      await list.choose('Boss', 'Rage Winterchill');
      await list.choose('Raid', 'Hyjal Summit');
      expect(list.chosen('Boss')).toBe('Rage Winterchill');
      expect(list.raids()).toEqual(['Hyjal Summit, The Barrow Deeps']);
      await list.choose('Raid', 'The Barrow Deeps');
      expect(list.chosen('Boss')).toBe('All bosses');
      expect(list.raids()).toEqual(['Hyjal Summit, The Barrow Deeps', 'The Barrow Deeps']);
      await list.choose('Raid', 'All raids');
      expect(list.chosen('Boss')).toBe('All bosses');
      expect(list.rows()).toHaveLength(4);
    });

    it('offers a boss once, with the name from the newest log', async () => {
      await saveLog(storedLog(14, [{ ...ANETHERON, name: 'Anéthéron' }]), []);
      await saveLog(storedLog(17, [ANETHERON, ONYXIA]), []);
      const list = await render();
      expect(list.options('Boss')).toEqual(['All bosses', 'Anetheron', 'Onyxia']);
    });

    it('shows all bosses again once the last log with the chosen one is gone', async () => {
      const list = await renderAll();
      await list.choose('Boss', 'Anetheron');
      await list.askToDelete(hyjalSummit);
      await list.answer('Delete', () => {
        expect(list.rows()).toHaveLength(3);
      });
      expect(list.chosen('Boss')).toBe('All bosses');
    });

    it('only has a choice if there is something to choose', async () => {
      await saveLog(twoRaids, []);
      const list = await render();
      expect(list.choices()).toEqual([]);
      await saveLog(hyjalSummit, []);
      await list.reload();
      expect(list.choices()).toEqual(['Raid', 'Boss', 'Sort by']);
      await list.askToDelete(twoRaids);
      await list.answer('Delete', () => {
        expect(list.rows()).toHaveLength(1);
      });
      await saveLog(storedLog(22, [ANETHERON]), []);
      await list.reload();
      expect(list.choices()).toEqual(['Sort by']);
      await saveLog(storedLog(23, [WINTERCHILL]), []);
      await list.reload();
      expect(list.choices()).toEqual(['Boss', 'Sort by']);
    });

    it('is still the same after the visitor opened one of them', async () => {
      const list = await renderAll();
      await list.choose('Raid', 'The Barrow Deeps');
      await list.choose('Boss', 'Kathris');
      await list.choose('Sort by', 'Oldest first');
      await list.reopen();
      expect(['Raid', 'Boss', 'Sort by'].map((name) => list.chosen(name))).toEqual([
        'The Barrow Deeps',
        'Kathris',
        'Oldest first',
      ]);
      expect(list.raids()).toEqual(['The Barrow Deeps', 'Hyjal Summit, The Barrow Deeps']);
    });

    it('moves the focus to the next one that it shows', async () => {
      const list = await renderAll();
      await list.choose('Sort by', 'Oldest first');
      await list.choose('Raid', 'The Barrow Deeps');
      await list.askToDelete(barrowDeeps);
      await list.answer('Delete', () => {
        expect(list.rows()).toHaveLength(1);
      });
      expect(document.activeElement?.textContent.trim()).toBe(
        'Delete Hyjal Summit, The Barrow Deeps, December 17, 2026 at 20:59',
      );
    });

    it('shows all raids again once the chosen one has none left', async () => {
      const list = await renderAll();
      await list.choose('Raid', 'Onyxia’s Lair');
      expect(list.rows()).toHaveLength(1);
      await list.askToDelete(onyxiasLair);
      await list.answer('Delete', () => {
        expect(list.rows()).toHaveLength(3);
      });
      expect(list.chosen('Raid')).toBe('All raids');
      expect(list.noneLeft).toHaveBeenCalledOnce();
    });
  });

  describe('when the visitor deletes a log', () => {
    it('asks first, and names the log', async () => {
      await saveLog(barrowDeeps, []);
      const list = await render();
      expect(list.question()).toBeUndefined();
      await list.askToDelete(barrowDeeps);
      expect(list.question()).toContain('The Barrow Deeps, December 14, 2026 at 20:59');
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
