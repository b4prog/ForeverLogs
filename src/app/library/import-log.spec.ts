import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import {
  at,
  BOSS,
  header,
  hit,
  KILL,
  MAGE,
  START,
  time,
  unit,
  WIPE,
} from '../combat-log/testing/invented-log';
import { importLog } from './import-log';
import { listLogs, openFight } from './log-database';

describe('importLog', () => {
  const mageHitsBoss = hit(unit(MAGE), unit(BOSS));
  const wipe = [at(10, START), at(12, mageHitsBoss), at(40, WIPE)];
  const kill = [at(100, START), at(130, mageHitsBoss), at(160, KILL)];

  function logFile(lines: string[], name = 'WoWCombatLog-122426_200000.txt'): File {
    return new File([lines.map((line) => `${line}\r\n`).join('')], name);
  }

  function run(file: File) {
    return importLog(file, () => undefined);
  }

  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('stores the fights of a log, and what a list of them shows', async () => {
    const file = logFile([at(0, header()), ...wipe, at(60, mageHitsBoss), ...kill]);
    const result = await run(file);
    const [log, ...others] = await listLogs();
    expect(result).toEqual({ kind: 'stored', log, skippedFights: 0 });
    expect(others).toEqual([]);
    expect(log).toMatchObject({
      startTime: time(0),
      fileName: 'WoWCombatLog-122426_200000.txt',
      fileSize: file.size,
    });
    expect(log?.storedSize).toBeGreaterThan(0);
    const bosses = [{ guid: BOSS, name: 'Frost Warden', health: 900, maxHealth: 1000 }];
    expect(log?.fights).toEqual([
      {
        encounterId: 3999,
        name: 'Frost Warden',
        difficultyId: 243,
        groupSize: 10,
        instanceId: 3052,
        instanceName: undefined,
        startTime: time(10),
        endTime: time(40),
        result: 'wipe',
        bosses,
      },
      expect.objectContaining({ startTime: time(100), endTime: time(160), result: 'kill', bosses }),
    ]);
    expect((await openFight(time(0), 1)).events.map(({ type }) => type)).toEqual([
      'ENCOUNTER_START',
      'SPELL_DAMAGE',
      'ENCOUNTER_END',
    ]);
  });

  it('keeps a fight that goes on until the end of the file', async () => {
    await run(logFile([at(0, header()), ...wipe.slice(0, 2)]));
    expect(await listLogs()).toMatchObject([{ fights: [{ result: 'unfinished' }] }]);
  });

  it('tells how much of the file it has read', async () => {
    const report = vi.fn<(progress: number) => void>();
    const padding = Array.from({ length: 12_000 }, () => at(60, mageHitsBoss));
    const file = logFile([at(0, header()), ...wipe, ...padding]);
    await importLog(file, report);
    const progress = report.mock.calls.flat();
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
    expect(progress[0]).toBeCloseTo(1_000_000 / file.size);
    expect(progress.at(-1)).toBe(1);
  });

  describe('when the browser already has the log', () => {
    const log = [at(0, header()), ...wipe];

    it('does not store it again, whatever the file is called', async () => {
      await run(logFile(log));
      const result = await run(logFile(log, 'copy.txt'));
      const logs = await listLogs();
      expect(logs).toMatchObject([{ fileName: 'WoWCombatLog-122426_200000.txt' }]);
      expect(result).toEqual({ kind: 'known', log: logs[0] });
    });

    it('takes the rest of the raid from a longer file', async () => {
      await run(logFile(log));
      expect(await run(logFile([...log, ...kill]))).toMatchObject({ kind: 'stored' });
      expect(await listLogs()).toMatchObject([
        { fights: [{ result: 'wipe' }, { result: 'kill' }] },
      ]);
    });

    it('keeps the longer file', async () => {
      await run(logFile([...log, ...kill]));
      expect(await run(logFile(log))).toMatchObject({ kind: 'known' });
      expect(await listLogs()).toMatchObject([{ fights: [{}, {}] }]);
    });

    it('keeps the longer file that another tab imports at the same time', async () => {
      const file = logFile(log);
      const pieces = [file.slice(), file.slice()];
      vi.spyOn(file, 'slice').mockImplementation(() => {
        const piece = pieces.pop() ?? new Blob();
        const arrayBuffer = async () => {
          if (pieces.length === 0) {
            await run(logFile([...log, ...kill]));
          }
          return piece.arrayBuffer();
        };
        return { size: piece.size, slice: () => ({ arrayBuffer }), arrayBuffer } as unknown as Blob;
      });
      const result = await run(file);
      const logs = await listLogs();
      expect(logs).toMatchObject([{ fights: [{}, {}] }]);
      expect(result).toEqual({ kind: 'known', log: logs[0] });
    });

    it('stores another recording of the same raid', async () => {
      await run(logFile(log));
      await run(logFile([at(1, header()), ...wipe]));
      expect(await listLogs()).toHaveLength(2);
    });
  });

  it('counts the fights that were recorded without Advanced Combat Logging', async () => {
    const file = logFile([at(0, header({ advanced: false })), ...wipe, at(90, header()), ...kill]);
    expect(await run(file)).toMatchObject({ kind: 'stored', skippedFights: 1 });
    expect(await listLogs()).toMatchObject([{ fights: [{ result: 'kill' }] }]);
  });

  describe('when it fails', () => {
    async function expectProblem(file: File, problem: string) {
      expect(await run(file)).toEqual({ kind: 'failed', problem });
    }

    it.each([
      ['an empty file', []],
      ['another text', ['Dear diary,', 'today we wiped 12 times.']],
      ['the log of another World of Warcraft', [at(0, header({ projectId: 1 })), ...wipe]],
      ['such a log without its start', [at(0, WIPE), at(1, header({ projectId: 1 })), ...wipe]],
    ])('refuses %s', async (_, lines) => {
      await expectProblem(logFile(lines), 'notALog');
    });

    it('explains that Advanced Combat Logging was off', async () => {
      await expectProblem(logFile([at(0, header({ advanced: false })), ...wipe]), 'basicLogging');
    });

    it('explains that the log has no boss fight', async () => {
      await expectProblem(logFile([at(0, header()), at(1, mageHitsBoss)]), 'noFights');
    });

    it('stores nothing of a file that changes while it is read', async () => {
      const file = logFile([at(0, header()), ...wipe]);
      const start = file.slice(0, file.size);
      const error = new DOMException('The file changed', 'NotReadableError');
      vi.spyOn(file, 'slice')
        .mockReturnValueOnce(start)
        .mockReturnValue({ arrayBuffer: () => Promise.reject(error) } as unknown as Blob);
      await expectProblem(file, 'unreadableFile');
      expect(await listLogs()).toEqual([]);
    });

    it('does not take a file that is gone for an empty one', async () => {
      const file = logFile([]);
      const error = new DOMException('The file is gone', 'NotFoundError');
      vi.spyOn(file, 'arrayBuffer').mockRejectedValue(error);
      await expectProblem(file, 'unreadableFile');
    });

    it('explains that the browser blocks storage', async () => {
      vi.stubGlobal('indexedDB', undefined);
      await expectProblem(logFile([at(0, header()), ...wipe]), 'storageBlocked');
    });

    it('leaves a trace of an error that nobody expects', async () => {
      const file = logFile([at(0, header()), ...wipe]);
      const error = new TypeError('A mistake in the site');
      vi.spyOn(file, 'slice').mockImplementation(() => {
        throw error;
      });
      const trace = vi.spyOn(console, 'error').mockReturnValue();
      await expectProblem(file, 'unexpected');
      expect(trace).toHaveBeenCalledWith(error);
    });
  });
});
