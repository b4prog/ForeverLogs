import { TestBed } from '@angular/core/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import type { FoundFight } from '../combat-log/build-fight';
import { packFight } from '../combat-log/pack-fight';
import { at, BOSS, cast, hit, KILL, MAGE, START, unit } from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { saveLog } from '../library/log-database';
import { summarize } from '../library/stored-log';
import { RoomView } from './room-view';

describe('RoomView', () => {
  const [mage, boss] = [unit(MAGE), unit(BOSS)];

  /** Shows the room of the only try in a log, which the browser can have lost. */
  async function render(found: FoundFight, { isStored = true } = {}) {
    const { fight } = found;
    const fights = [summarize(fight)];
    const log = { startTime: 1, fileName: 'WoWCombatLog.txt', fileSize: 1, storedSize: 1, fights };
    await saveLog(log, isStored ? [await packFight(found)] : []);
    const fixture = TestBed.createComponent(RoomView);
    fixture.componentRef.setInput('fight', fight);
    fixture.componentRef.setInput('log', log);
    fixture.detectChanges();
    const view = fixture.nativeElement as HTMLElement;
    const text = (selector: string) =>
      view.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim();
    const messageBefore = text('[role=status]');
    await fixture.whenStable();
    return {
      messageBefore,
      message: text('[role=status]'),
      size: text('figcaption span'),
      label: view.querySelector('[role=img]')?.getAttribute('aria-label'),
      note: text('p:not([role])'),
    };
  }

  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the drawing of a room that the site knows', async () => {
    const [start, end] = [START, KILL].map((line) =>
      line.replace('3999,"Frost Warden"', '1084,"Onyxia"'),
    );
    const view = await render(readFight(at(10, start ?? ''), at(60, end ?? '')));
    expect(view.messageBefore).toBe('Drawing the room…');
    expect(view.label).toBe('The room of Onyxia, 130 by 175 yards');
    expect(view.note).toBeUndefined();
    expect(view.message).toBe('');
  });

  it('draws any other room from the log, and says so', async () => {
    const found = readFight(
      at(10, START),
      at(20, cast(mage, { x: 0, y: 0 })),
      at(30, cast(mage, { x: 12, y: 0 })),
      at(60, KILL),
    );
    const view = await render(found);
    expect(view.size).toBe('6 × 18 yards, north is up');
    expect(view.note).toMatch(/^ForeverLogs does not know this room yet, so the drawing shows/);
    expect(view.message).toBe('');
  });

  it('says that the log does not tell where anybody was', async () => {
    const view = await render(readFight(at(10, START), at(20, hit(mage, boss)), at(60, KILL)));
    expect(view.size).toBeUndefined();
    expect(view.message).toBe('The log does not tell where anybody was in this room.');
  });

  it('says that the room could not be opened', async () => {
    const found = readFight(at(10, START), at(20, cast(mage)), at(60, KILL));
    const view = await render(found, { isStored: false });
    expect(view.size).toBeUndefined();
    expect(view.message).toBe('The room could not be opened. Reload this page to try again.');
  });
});
