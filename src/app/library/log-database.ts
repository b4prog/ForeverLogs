import type { Fight } from '../combat-log/fight';
import { unpackFight } from '../combat-log/pack-fight';
import { ImportError } from './import-state';
import type { StoredLog } from './stored-log';

const DATABASE = 'foreverlogs';
const VERSION = 1;

/** Has each `StoredLog`, by the start of its recording. */
const LOGS = 'logs';

/** Has what `packFight` gave, by the start of the recording and the position of the fight in the log. */
const FIGHTS = 'fights';

/** A stored log with what `packFight` gave for each of its fights. */
export interface PackedLog {
  log: StoredLog;
  fights: ArrayBuffer[];
}

/** Gives the logs that this browser keeps, the oldest first. */
export function listLogs(): Promise<StoredLog[]> {
  return access(
    'readonly',
    (stores) => stores.objectStore(LOGS).getAll() as IDBRequest<StoredLog[]>,
  );
}

/** Gives the log of a recording, if this browser has everything of a file with this size. */
export async function findLog(startTime: number, fileSize: number): Promise<StoredLog | undefined> {
  const log = await access('readonly', (stores) => getLog(stores, startTime));
  return hasAll(log, fileSize) ? log : undefined;
}

/**
 * Stores a log and its packed fights instead of what the browser had of the recording.
 *
 * If it already has everything of the file, because another tab was faster, it keeps that log and gives
 * it back.
 */
export async function saveLog(
  log: StoredLog,
  fights: ArrayBuffer[],
): Promise<StoredLog | undefined> {
  const known = await access('readwrite', (stores) => {
    const request = getLog(stores, log.startTime);
    request.onsuccess = () => {
      if (!hasAll(request.result, log.fileSize)) {
        replaceLog(stores, log, fights);
      }
    };
    return request;
  });
  return hasAll(known, log.fileSize) ? known : undefined;
}

/** The file of a recording grows until its end, so the visitor may have imported less of it before. */
function hasAll(log: StoredLog | undefined, fileSize: number): boolean {
  return log !== undefined && log.fileSize >= fileSize;
}

function getLog(stores: IDBTransaction, startTime: number): IDBRequest<StoredLog | undefined> {
  return stores.objectStore(LOGS).get(startTime) as IDBRequest<StoredLog | undefined>;
}

function replaceLog(stores: IDBTransaction, log: StoredLog, fights: ArrayBuffer[]): void {
  deleteFights(stores, log.startTime);
  const fightStore = stores.objectStore(FIGHTS);
  fights.forEach((fight, position) => fightStore.put(fight, [log.startTime, position]));
  stores.objectStore(LOGS).put(log);
}

function deleteFights(stores: IDBTransaction, startTime: number): void {
  stores.objectStore(FIGHTS).delete(allFights(startTime));
}

/** The keys of all fights of a log, whatever their position. */
function allFights(startTime: number): IDBKeyRange {
  // An array comes after every number.
  return IDBKeyRange.bound([startTime], [startTime, []]);
}

/** Deletes a log and its fights. */
export async function deleteLog(startTime: number): Promise<void> {
  await access('readwrite', (stores) => {
    deleteFights(stores, startTime);
    return stores.objectStore(LOGS).delete(startTime);
  });
}

/** Reads a fight of a stored log. The position is the one in `StoredLog.fights`. */
export async function openFight(startTime: number, position: number): Promise<Fight> {
  const fight = await access(
    'readonly',
    (stores) =>
      stores.objectStore(FIGHTS).get([startTime, position]) as IDBRequest<ArrayBuffer | undefined>,
  );
  if (!fight) {
    throw new Error('The browser does not have this fight');
  }
  return unpackFight(fight);
}

/**
 * Reads a log and all its fights in the same transaction. Otherwise, another tab could replace the log in between, and
 * the fights would be from a longer version of it.
 */
export async function readPackedLog(startTime: number): Promise<PackedLog> {
  const fights: ArrayBuffer[] = [];
  const log = await access('readonly', (stores) => {
    const request = stores.objectStore(FIGHTS).getAll(allFights(startTime));
    request.onsuccess = () => {
      fights.push(...(request.result as ArrayBuffer[]));
    };
    return getLog(stores, startTime);
  });
  if (!log) {
    throw new Error('The browser does not have this log');
  }
  return { log, fights };
}

/**
 * Runs requests in a transaction, which stores everything or nothing, and gives the result of the one
 * that the function returns.
 *
 * The database is only open for that time. Otherwise, a tab that the visitor forgot would prevent a
 * later version of the site from changing the database.
 */
async function access<T>(
  mode: IDBTransactionMode,
  request: (stores: IDBTransaction) => IDBRequest<T>,
): Promise<T> {
  try {
    const database = await openDatabase();
    try {
      const transaction = database.transaction([LOGS, FIGHTS], mode);
      const returned = request(transaction);
      await finish(transaction);
      return returned.result;
    } finally {
      database.close();
    }
  } catch (cause) {
    const isFull = cause instanceof DOMException && cause.name === 'QuotaExceededError';
    throw new ImportError(isFull ? 'storageFull' : 'storageBlocked', { cause });
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(LOGS, { keyPath: 'startTime' });
      request.result.createObjectStore(FIGHTS);
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('The database did not open'));
    };
  });
}

function finish(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => {
      resolve();
    };
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('The transaction stopped'));
    };
  });
}
