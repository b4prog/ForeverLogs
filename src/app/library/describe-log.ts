import type { StoredLog } from './stored-log';

const DATE = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'long',
  timeStyle: 'short',
  hourCycle: 'h23',
});

/** What a page says in the place of the logs if the browser did not let the site read them. */
export const UNREADABLE_LOGS =
  'Your browser does not let this site read stored logs. This can happen in a private window, or when you block cookies. Check that, then reload this page.';

/** Stands for the name of a raid that the log does not name. */
export const UNKNOWN_RAID = 'Unknown raid';

/** When a recording or a try started, such as `December 17, 2026 at 20:59`. */
export function formatStart({ startTime }: { startTime: number }): string {
  return DATE.format(startTime);
}

/** The raids of a log, in the order of the night. */
export function nameRaids({ fights }: StoredLog): string {
  const names = fights.map(({ instanceName }) => instanceName ?? UNKNOWN_RAID);
  return [...new Set(names)].join(', ');
}

/** What tells a log apart from the others, such as `Hyjal Summit, December 17, 2026 at 20:59`. */
export function nameLog(log: StoredLog): string {
  return `${nameRaids(log)}, ${formatStart(log)}`;
}

/** Such as `12 tries, 6 kills`. */
export function countTries(log: StoredLog): string {
  return `${count(log.fights.length, 'try', 'tries')}, ${count(countKills(log), 'kill', 'kills')}`;
}

export function countKills({ fights }: StoredLog): number {
  return fights.filter(({ result }) => result === 'kill').length;
}

/** A number with its noun, such as `1 try` or `2 tries`. */
export function count(number: number, one: string, several: string): string {
  return `${number.toString()} ${number === 1 ? one : several}`;
}
