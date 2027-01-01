import { nameRaids } from '../library/describe-log';
import { nameFight } from '../library/describe-try';
import { type PackedLog, readPackedLog } from '../library/log-database';
import { findTries, type StoredLog, type Try } from '../library/stored-log';
import { writeSharedLog } from './shared-log';

/** The page that shows a log without the site. `tools/build-viewer.mjs` makes it, and it lies next to the site. */
const VIEWER = 'viewer.html';

/** Where the log goes in that page. */
const PLACE = '<!-- The log goes here. -->';

/** What is between the words of a name, in any language. Not every system allows all of it in the name of a file. */
const SEPARATORS = /[^\p{L}\p{M}\p{N}'’]+/gu;

/**
 * Makes a file that shows a stored log in any browser, without the site. It has all tries of the log, or only the one at
 * a position.
 *
 * The fights are in it as this browser keeps them, so it is much smaller than the log of the game.
 */
export async function makeFile(startTime: number, position?: number): Promise<File> {
  const [viewer, stored] = await Promise.all([loadViewer(), readPackedLog(startTime)]);
  const only = position === undefined ? undefined : findTry(stored.log, position);
  const { log, fights } = only ? leaveOnly(stored, only) : stored;
  const parts = [viewer.start, ...writeSharedLog(log, fights), viewer.end];
  return new File(parts, nameFile(log, only), { type: 'text/html' });
}

function findTry(log: StoredLog, position: number): Try {
  const found = findTries(log.fights, position).find((fight) => fight.position === position);
  if (!found) {
    throw new Error('The browser does not have this fight');
  }
  return found;
}

/** Gives the log as if it only had this try, which keeps its numbers. */
function leaveOnly({ log, fights }: PackedLog, only: Try): PackedLog {
  const { position, number, killNumber, ...summary } = only;
  return {
    log: { ...log, fights: [{ ...summary, numbers: { number, killNumber } }] },
    fights: fights.slice(position, position + 1),
  };
}

/** Loads the page that shows a log, in two parts: what comes before the log, and what comes after it. */
async function loadViewer(): Promise<{ start: string; end: string }> {
  // An older one that the browser still has could not know everything that this version of the site stores.
  const response = await fetch(VIEWER, { cache: 'no-cache' });
  const [start, end] = (await response.text()).split(PLACE);
  if (!response.ok || start === undefined || end === undefined) {
    throw new Error('The site does not have the page that shows a log');
  }
  return { start, end };
}

/** Such as `ForeverLogs-2026-12-17-Hyjal-Summit.html` or `ForeverLogs-2026-12-17-Anetheron-try-2.html`. */
function nameFile(log: StoredLog, only?: Try): string {
  const date = new Date((only ?? log).startTime);
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => part.toString().padStart(2, '0'))
    .join('-');
  const name = `ForeverLogs ${day} ${only ? nameFight(only) : nameRaids(log)}`;
  return `${name.replace(SEPARATORS, '-')}.html`;
}
