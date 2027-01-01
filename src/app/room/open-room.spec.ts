import { TestBed } from '@angular/core/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { packFight } from '../combat-log/pack-fight';
import { at, BOSS, cast, hit, MAGE, START, unit, WIPE } from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { saveLog } from '../library/log-database';
import { LOG_SOURCE } from '../library/log-source';
import { type StoredLog, summarize } from '../library/stored-log';
import { KNOWN_ROOMS } from './known-rooms';
import { openRoom } from './open-room';
import { findFloor } from './testing/find-floor';

describe('openRoom', () => {
  const [FROST_WARDEN, ICE_QUEEN, ONYXIA] = [3999, 3998, 1084];

  /** Stores a log that has a try for each of these encounters, with an event in it. */
  async function store(...tries: [number, string][]): Promise<StoredLog> {
    const found = tries.map(([encounterId, event]) => {
      const [start, end] = [START, WIPE].map((line) =>
        line.replace('3999', encounterId.toString()),
      );
      return readFight(at(10, start ?? ''), at(20, event), at(30, end ?? ''));
    });
    const fights = found.map(({ fight }) => summarize(fight));
    const log = { startTime: 1, fileSize: 1, fights };
    await saveLog(log, await Promise.all(found.map(packFight)));
    return log;
  }

  const castAt = (x: number, y: number) => cast(unit(MAGE), { x, y });
  const open = (log: StoredLog, encounterId: number) =>
    openRoom(TestBed.inject(LOG_SOURCE), log, encounterId);

  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('gives the drawing that the site has', async () => {
    const log = await store([ONYXIA, castAt(0, 0)]);
    const room = await open(log, ONYXIA);
    expect(room).toBeDefined();
    expect(room).toBe(KNOWN_ROOMS.get(ONYXIA));
  });

  it('draws any other room from all the tries in it', async () => {
    const log = await store(
      [FROST_WARDEN, castAt(100, 0)],
      [ICE_QUEEN, castAt(130, 0)],
      [FROST_WARDEN, castAt(100, 40)],
    );
    const room = await open(log, FROST_WARDEN);
    const isFloor = findFloor(room ?? { floor: [] });
    expect(isFloor({ x: 100, y: 0 })).toBe(true);
    expect(isFloor({ x: 100, y: 40 })).toBe(true);
    expect(isFloor({ x: 130, y: 0 })).toBe(false);
  });

  it('gives nothing if the log does not tell where anybody was', async () => {
    const log = await store([FROST_WARDEN, hit(unit(MAGE), unit(BOSS))]);
    expect(await open(log, FROST_WARDEN)).toBeUndefined();
  });
});
