import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { listLogs, saveLog } from './log-database';
import { LogLibrary } from './log-library';
import type { StoredLog } from './stored-log';

describe('LogLibrary', () => {
  const [monday, tuesday, wednesday] = [21, 22, 23].map((day): StoredLog => ({
    startTime: Date.UTC(2026, 11, day),
    fileName: 'WoWCombatLog.txt',
    fileSize: 1000,
    storedSize: 100,
    fights: [],
  })) as [StoredLog, StoredLog, StoredLog];

  async function open(...logs: StoredLog[]) {
    for (const log of logs) {
      await saveLog(log, []);
    }
    const library = TestBed.inject(LogLibrary);
    const settle = () => TestBed.inject(ApplicationRef).whenStable();
    return { library, settle };
  }

  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('finds a log by the start of its recording', async () => {
    const { library, settle } = await open(monday, tuesday);
    expect(library.isLoading()).toBe(true);
    expect(library.find(monday.startTime)).toBeUndefined();
    await settle();
    expect(library.isLoading()).toBe(false);
    expect(library.find(monday.startTime)).toEqual(monday);
    expect(library.find(wednesday.startTime)).toBeUndefined();
  });

  it('tells when the browser does not let it read the logs, and can read them later', async () => {
    const { library, settle } = await open(monday);
    const database = indexedDB;
    vi.stubGlobal('indexedDB', undefined);
    await settle();
    expect(library.hasFailed()).toBe(true);
    expect(library.logs()).toEqual([]);
    vi.stubGlobal('indexedDB', database);
    library.reload();
    await settle();
    expect(library.hasFailed()).toBe(false);
    expect(library.logs()).toEqual([monday]);
  });

  it('deletes a log from the browser and from its list', async () => {
    const { library, settle } = await open(monday, tuesday);
    await settle();
    await library.delete(monday);
    expect(library.logs()).toEqual([tuesday]);
    expect(await listLogs()).toEqual([tuesday]);
  });

  it('lists what an import adds while a log is deleted', async () => {
    const { library, settle } = await open(monday, tuesday);
    await settle();
    await saveLog(wednesday, []);
    const deletion = library.delete(monday);
    library.reload();
    await deletion;
    await settle();
    expect(library.logs()).toEqual([wednesday, tuesday]);
  });

  it('keeps a log in the list if the browser does not delete it', async () => {
    const { library, settle } = await open(monday);
    await settle();
    vi.stubGlobal('indexedDB', undefined);
    await expect(library.delete(monday)).rejects.toMatchObject({ problem: 'storageBlocked' });
    expect(library.logs()).toEqual([monday]);
  });
});
