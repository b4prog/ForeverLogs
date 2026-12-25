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

/** Gives the logs that this browser keeps, the oldest first. */
export function listLogs(): Promise<StoredLog[]> {
  return access(
    'readonly',
    (stores) => stores.objectStore(LOGS).getAll() as IDBRequest<StoredLog[]>,
  );
}

export function findLog(startTime: number): Promise<StoredLog | undefined> {
  return access(
    'readonly',
    (stores) => stores.objectStore(LOGS).get(startTime) as IDBRequest<StoredLog | undefined>,
  );
}

/** Stores a log and its packed fights instead of what the browser had of it. */
export async function saveLog(log: StoredLog, fights: ArrayBuffer[]): Promise<void> {
  await access('readwrite', (stores) => {
    const fightStore = stores.objectStore(FIGHTS);
    // An array comes after every number.
    fightStore.delete(IDBKeyRange.bound([log.startTime], [log.startTime, []]));
    fights.forEach((fight, position) => fightStore.put(fight, [log.startTime, position]));
    return stores.objectStore(LOGS).put(log);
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
 * Runs requests in a transaction, which stores everything or nothing, and gives the result of the last.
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
      const lastRequest = request(transaction);
      await finish(transaction);
      return lastRequest.result;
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
