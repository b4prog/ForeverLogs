import { IDBFactory, IDBKeyRange, IDBObjectStore } from 'fake-indexeddb';
import { FightFinder } from '../combat-log/fight-finder';
import { LogReader } from '../combat-log/log-reader';
import { packFight, unpackFight } from '../combat-log/pack-fight';
import { at, KILL, START, WIPE } from '../combat-log/testing/invented-log';
import {
  deleteLog,
  findLog,
  listLogs,
  openFight,
  type PackedLog,
  readPackedLog,
  saveLog,
} from './log-database';
import type { StoredLog } from './stored-log';

describe('log database', () => {
  const [monday, tuesday] = [Date.UTC(2026, 11, 21), Date.UTC(2026, 11, 22)];

  function storedLog(startTime: number, fileSize = 1000): StoredLog {
    return { startTime, fileSize, fights: [] };
  }

  async function pack(...lines: string[]): Promise<ArrayBuffer> {
    const finder = new FightFinder();
    const reader = new LogReader();
    lines.forEach((line) => finder.add(line, reader.read(line)));
    const found = finder.finish();
    if (!found) {
      throw new Error('Expected a fight');
    }
    return packFight(found);
  }

  /** Stops the transaction once the request runs, as browsers do when the disk is full. */
  function refuseSpace(this: IDBObjectStore): IDBRequest {
    const request = this.count();
    request.onsuccess = () => {
      const error = new DOMException('The disk is full', 'QuotaExceededError');
      Object.assign(this.transaction, { error }).abort();
    };
    return request;
  }

  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('starts without any log', async () => {
    expect(await listLogs()).toEqual([]);
    expect(await findLog(monday, 0)).toBeUndefined();
  });

  it('lists the stored logs, the oldest first', async () => {
    await saveLog(storedLog(tuesday), []);
    await saveLog(storedLog(monday), []);
    expect(await listLogs()).toEqual([storedLog(monday), storedLog(tuesday)]);
  });

  it('finds a log that has everything of a file', async () => {
    await saveLog(storedLog(monday, 1000), []);
    expect(await findLog(monday, 1000)).toEqual(storedLog(monday, 1000));
    expect(await findLog(monday, 1001)).toBeUndefined();
    expect(await findLog(tuesday, 1000)).toBeUndefined();
  });

  it('opens each fight of a log', async () => {
    const [wipe, kill] = [
      await pack(at(10, START), at(40, WIPE)),
      await pack(at(100, START), at(160, KILL)),
    ];
    await saveLog(storedLog(monday), [wipe, kill]);
    expect(await openFight(monday, 0)).toMatchObject({ result: 'wipe' });
    expect(await openFight(monday, 1)).toMatchObject({ result: 'kill' });
  });

  it('replaces a log with all its fights, and leaves the other logs alone', async () => {
    const [wipe, kill] = [
      await pack(at(10, START), at(40, WIPE)),
      await pack(at(100, START), at(160, KILL)),
    ];
    await saveLog(storedLog(tuesday), [wipe]);
    await saveLog(storedLog(monday), [wipe, wipe]);
    await saveLog(storedLog(monday, 2000), [kill]);
    expect(await listLogs()).toEqual([storedLog(monday, 2000), storedLog(tuesday)]);
    expect(await openFight(monday, 0)).toMatchObject({ result: 'kill' });
    await expect(openFight(monday, 1)).rejects.toThrow('does not have this fight');
    expect(await openFight(tuesday, 0)).toMatchObject({ result: 'wipe' });
  });

  it('reads a log with all its fights, even if another tab replaces it meanwhile', async () => {
    const [wipe, kill] = [
      await pack(at(10, START), at(40, WIPE)),
      await pack(at(100, START), at(160, KILL)),
    ];
    const readResults = async ({ fights }: PackedLog) =>
      (await Promise.all(fights.map(unpackFight))).map(({ result }) => result);
    await saveLog(storedLog(tuesday), [kill]);
    await saveLog(storedLog(monday), [wipe, kill]);
    const [before] = await Promise.all([
      readPackedLog(monday),
      saveLog(storedLog(monday, 2000), [kill, wipe, wipe]),
    ]);
    expect(before.log).toEqual(storedLog(monday));
    expect(await readResults(before)).toEqual(['wipe', 'kill']);
    const after = await readPackedLog(monday);
    expect(after.log).toEqual(storedLog(monday, 2000));
    expect(await readResults(after)).toEqual(['kill', 'wipe', 'wipe']);
  });

  it.each([1000, 2000])('keeps a log of 2000 bytes instead of one of %i', async (fileSize) => {
    const kill = await pack(at(100, START), at(160, KILL));
    expect(await saveLog(storedLog(monday, 2000), [kill])).toBeUndefined();
    const wipe = await pack(at(10, START), at(40, WIPE));
    expect(await saveLog(storedLog(monday, fileSize), [wipe])).toEqual(storedLog(monday, 2000));
    expect(await listLogs()).toEqual([storedLog(monday, 2000)]);
    expect(await openFight(monday, 0)).toMatchObject({ result: 'kill' });
  });

  it('keeps what it had when there is not enough space for the new version of a log', async () => {
    await saveLog(storedLog(monday), [await pack(at(10, START), at(40, WIPE))]);
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(refuseSpace);
    await expect(saveLog(storedLog(monday, 2000), [])).rejects.toMatchObject({
      problem: 'storageFull',
    });
    put.mockRestore();
    expect(await listLogs()).toEqual([storedLog(monday)]);
    expect(await openFight(monday, 0)).toMatchObject({ result: 'wipe' });
  });

  it('deletes a log with all its fights, and leaves the other logs alone', async () => {
    const wipe = await pack(at(10, START), at(40, WIPE));
    await saveLog(storedLog(monday), [wipe, wipe]);
    await saveLog(storedLog(tuesday), [wipe]);
    await deleteLog(monday);
    expect(await listLogs()).toEqual([storedLog(tuesday)]);
    await expect(openFight(monday, 0)).rejects.toThrow('does not have this fight');
    await expect(openFight(monday, 1)).rejects.toThrow('does not have this fight');
    expect(await openFight(tuesday, 0)).toMatchObject({ result: 'wipe' });
  });

  it('tells that the browser blocks storage', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new DOMException('Storage is blocked', 'SecurityError');
      },
    });
    await expect(listLogs()).rejects.toMatchObject({ problem: 'storageBlocked' });
  });
});
