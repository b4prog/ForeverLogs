import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { packFight } from '../combat-log/pack-fight';
import { at, KILL, START, WIPE } from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { saveLog } from '../library/log-database';
import { findTries, type FightSummary, type StoredLog, summarize } from '../library/stored-log';
import { makeFile } from './make-file';
import { openSharedFight, readSharedLog } from './shared-log';

describe('makeFile', () => {
  const VIEWER = '<body><p>Before</p><!-- The log goes here. --><p>After</p></body>';
  const zone = 'ZONE_CHANGE,3052,"The Deeps",243';
  const wipe = readFight(at(0, zone), at(60, START), at(120, WIPE));
  const found = [
    wipe,
    readFight(at(0, zone), at(300, START), at(365, KILL)),
    readFight(at(0, zone), at(600, START), at(660, KILL)),
  ];
  const fights = found.map(({ fight }) => summarize(fight));
  const startTime = new Date(2026, 11, 24, 20).getTime();
  const log: StoredLog = { startTime, fileSize: 1, fights };

  /** Gives this page to the browser when it asks the site for the viewer. */
  function serve(page: string, status = 200) {
    const load = vi.fn<typeof fetch>(() => Promise.resolve(new Response(page, { status })));
    vi.stubGlobal('fetch', load);
    return load;
  }

  /** Opens the file, as the browser of somebody else does. */
  async function open(file: File): Promise<Document> {
    return new DOMParser().parseFromString(await file.text(), 'text/html');
  }

  beforeEach(async () => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
    await saveLog(log, await Promise.all(found.map(packFight)));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('puts a whole log into the viewer of this version of the site', async () => {
    const load = serve(VIEWER);
    const file = await makeFile(startTime);
    expect(load).toHaveBeenCalledExactlyOnceWith('viewer.html', { cache: 'no-cache' });
    expect(file.type).toBe('text/html');
    const page = await open(file);
    expect([...page.body.children].map(({ tagName }) => tagName)).toEqual([
      'P',
      ...Array.from({ length: 4 }, () => 'SCRIPT'),
      'P',
    ]);
    expect(readSharedLog(page)).toEqual(log);
    expect(await openSharedFight(page, 2)).toEqual(found[2]?.fight);
  });

  it('puts nothing of the other tries into the file of a single one, but keeps what it is called', async () => {
    serve(VIEWER);
    const page = await open(await makeFile(startTime, 2));
    const shared = readSharedLog(page);
    expect(shared.fights).toEqual([{ ...fights[2], numbers: { number: 3, killNumber: 2 } }]);
    expect(findTries(shared.fights, 0)).toEqual([
      expect.objectContaining({ number: 3, killNumber: 2, position: 0 }),
    ]);
    expect(await openSharedFight(page, 0)).toEqual(found[2]?.fight);
    await expect(openSharedFight(page, 1)).rejects.toThrow('does not have this fight');
  });

  it.each([
    ['a log', undefined, 'ForeverLogs-2026-12-24-The-Deeps.html'],
    ['a wipe', 0, 'ForeverLogs-2026-12-24-Frost-Warden-try-1.html'],
    ['one of several kills', 2, 'ForeverLogs-2026-12-24-Frost-Warden-kill-2.html'],
  ])('names the file of %s', async (_, position, name) => {
    serve(VIEWER);
    expect(await makeFile(startTime, position)).toHaveProperty('name', name);
  });

  it('leaves out of the name what not every system allows, in any language', async () => {
    serve(VIEWER);
    const names = ['Onyxia’s Lair', "Repaire d'Onyxia", 'Ruinen: "Süd/West"?', '海加尔山'];
    const raids = names.map((instanceName, instanceId) => ({
      ...summarize(wipe.fight),
      instanceName,
      instanceId,
    }));
    const nameLonger = async (fileSize: number, visited: FightSummary[]) => {
      await saveLog({ startTime, fileSize, fights: visited }, []);
      return (await makeFile(startTime)).name;
    };
    expect(await nameLonger(2, raids.slice(0, 3))).toBe(
      "ForeverLogs-2026-12-24-Onyxia’s-Lair-Repaire-d'Onyxia-Ruinen-Süd-West-.html",
    );
    expect(await nameLonger(3, raids.slice(3))).toBe('ForeverLogs-2026-12-24-海加尔山.html');
  });

  it.each([
    ['the site does not have it', VIEWER, 404],
    ['it has no place for the log', '<body></body>', 200],
  ])('makes no file without the viewer, such as if %s', async (_, page, status) => {
    serve(page, status);
    await expect(makeFile(startTime)).rejects.toThrow('does not have the page that shows a log');
  });

  it('makes no file if the browser does not have the log or the try any more', async () => {
    serve(VIEWER);
    await expect(makeFile(1)).rejects.toThrow('does not have this log');
    await expect(makeFile(startTime, 3)).rejects.toThrow('does not have this fight');
  });
});
