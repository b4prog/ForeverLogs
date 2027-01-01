import { resource } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import type { FoundFight } from '../combat-log/build-fight';
import { packFight } from '../combat-log/pack-fight';
import { at, BOSS, cast, hit, KILL, MAGE, START, unit } from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { saveLog } from '../library/log-database';
import { LOG_SOURCE } from '../library/log-source';
import { summarize } from '../library/stored-log';
import { openRoom } from '../room/open-room';
import { FightRoom, ROOM_VIEWS } from './fight-room';

describe('FightRoom', () => {
  const [mage, boss] = [unit(MAGE), unit(BOSS)];

  /** Shows the only try of a log, which the browser can have lost. */
  async function render(found: FoundFight, { isStored = true, view: id = 'replay' } = {}) {
    const { fight } = found;
    const fights = [summarize(fight)];
    const log = { startTime: 1, fileSize: 1, fights };
    await saveLog(log, isStored ? [await packFight(found)] : []);
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const room = TestBed.runInInjectionContext(() =>
      resource({ loader: () => openRoom(TestBed.inject(LOG_SOURCE), log, fight.encounterId) }),
    );
    const fixture = TestBed.createComponent(FightRoom);
    fixture.componentRef.setInput('fight', fight);
    fixture.componentRef.setInput('room', room);
    fixture.componentRef.setInput(
      'view',
      ROOM_VIEWS.find((view) => view.id === id),
    );
    fixture.detectChanges();
    const view = fixture.nativeElement as HTMLElement;
    const text = (selector: string) =>
      view.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim();
    const messageBefore = text('[role=status]');
    await fixture.whenStable();
    return {
      messageBefore,
      message: text('[role=status]'),
      label: view.querySelector('[role=img]')?.getAttribute('aria-label'),
      title: text('h2'),
      labels: [...view.querySelectorAll('[role=img]')].map((image) =>
        image.getAttribute('aria-label'),
      ),
      time: text('.time'),
      note: text(':scope > p:not([role])'),
    };
  }

  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('plays the try in the drawing of a room that the site knows', async () => {
    const [start, end] = [START, KILL].map((line) =>
      line.replace('3999,"Frost Warden"', '1084,"Onyxia"'),
    );
    const view = await render(readFight(at(10, start ?? ''), at(60, end ?? '')));
    expect(view.messageBefore).toBe('Drawing the room…');
    expect(view.label).toBe('The room of Onyxia, 130 by 177 yards');
    expect(view.time).toBe('0:00 / 0:50');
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
    expect(view.label).toBe('The room of Frost Warden, 6 by 18 yards');
    expect(view.time).toBe('0:00 / 0:50');
    expect(view.note).toMatch(/^ForeverLogs does not know this room yet, so the drawing shows/);
    expect(view.message).toBe('');
  });

  it('shows the heatmap in the same drawing', async () => {
    const found = readFight(
      at(10, START),
      at(20, cast(mage, { x: 0, y: 0 })),
      at(22, cast(mage, { x: 12, y: 0 })),
      at(60, KILL),
    );
    const view = await render(found, { view: 'heatmap' });
    expect(view.title).toBe('Heatmap');
    expect(view.time).toBeUndefined();
    expect(view.labels).toEqual([
      'The room of Frost Warden, 6 by 18 yards',
      expect.stringMatching(/^Heatmap of the raid/),
    ]);
  });

  it('says that the log does not tell where anybody was', async () => {
    const view = await render(readFight(at(10, START), at(20, hit(mage, boss)), at(60, KILL)));
    expect(view.time).toBeUndefined();
    expect(view.message).toBe('The log does not tell where anybody was in this room.');
  });

  it('says that the room could not be opened', async () => {
    const found = readFight(at(10, START), at(20, cast(mage)), at(60, KILL));
    const view = await render(found, { isStored: false });
    expect(view.time).toBeUndefined();
    expect(view.message).toBe('The room could not be opened. Reload this page to try again.');
  });
});
