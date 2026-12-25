import type { StoredLog } from './stored-log';

const DATE = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'long',
  timeStyle: 'short',
  hourCycle: 'h23',
});

/** When the recording started, such as `December 17, 2026 at 20:59`. */
export function formatStart({ startTime }: StoredLog): string {
  return DATE.format(startTime);
}

/** The raids of a log, in the order of the night. */
export function nameRaids({ fights }: StoredLog): string {
  const names = fights.map(({ instanceName }) => instanceName ?? 'Unknown raid');
  return [...new Set(names)].join(', ');
}

/** What tells a log apart from the others, such as `Hyjal Summit, December 17, 2026 at 20:59`. */
export function nameLog(log: StoredLog): string {
  return `${nameRaids(log)}, ${formatStart(log)}`;
}

/** Such as `12 tries, 6 kills`. */
export function countTries({ fights }: StoredLog): string {
  const kills = fights.filter(({ result }) => result === 'kill').length;
  return `${count(fights.length, 'try', 'tries')}, ${count(kills, 'kill', 'kills')}`;
}

/** A number with its noun, such as `1 try` or `2 tries`. */
export function count(number: number, one: string, several: string): string {
  return `${number.toString()} ${number === 1 ? one : several}`;
}
