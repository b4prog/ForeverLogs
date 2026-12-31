import type { Boss, FightResult } from '../combat-log/fight';
import type { FightSummary, Try } from './stored-log';

const RESULTS: Readonly<Record<FightResult, string>> = {
  kill: 'Kill',
  wipe: 'Wipe',
  unfinished: 'Unfinished',
};

const TIME = new Intl.DateTimeFormat('en-US', { timeStyle: 'short', hourCycle: 'h23' });

/**
 * Keeps two significant digits. So most numbers are as short as `42%`, but a boss that was almost
 * dead has `0.42%` and not `0%`.
 */
const PERCENTAGE = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumSignificantDigits: 2,
});

/** Such as `Try 2` or `Kill`. A kill only has a number if the log has several of the same boss. */
export function nameTry({ result, number, killNumber }: Try): string {
  if (result !== 'kill') {
    return `Try ${number.toString()}`;
  }
  return killNumber === undefined ? 'Kill' : `Kill ${killNumber.toString()}`;
}

/** Such as `Frost Warden, try 2` or `Frost Warden, kill`. */
export function nameFight(fight: Try): string {
  return `${fight.name}, ${nameTry(fight).toLowerCase()}`;
}

/** How a try went, such as `Wipe · 42% left · 4 min 5 s`. The name of a kill already tells the result. */
export function describeTry(fight: FightSummary): string {
  const result = fight.result === 'kill' ? [] : [nameResult(fight), ...describeHealth(fight)];
  return [...result, formatDuration(fight)].join(' · ');
}

export function nameResult({ result }: FightSummary): string {
  return RESULTS[result];
}

/** When the raid pulled the boss, such as `21:14`. */
export function formatPull({ startTime }: FightSummary): string {
  return TIME.format(startTime);
}

/** Such as `4 min 5 s`. */
export function formatDuration({ startTime, endTime }: FightSummary): string {
  const total = Math.floor((endTime - startTime) / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = `${(total % 60).toString()} s`;
  return minutes > 0 ? `${minutes.toString()} min ${seconds}` : seconds;
}

/** What was left of each boss, such as `17% left`. It only names them if there are several. */
export function describeHealth({ bosses }: FightSummary): string[] {
  if (bosses.length === 0) {
    return ['No boss was hurt'];
  }
  return bosses.map((boss) => (bosses.length > 1 ? `${boss.name} ` : '') + describeLeft(boss));
}

function describeLeft({ health, maxHealth }: Boss): string {
  return `${PERCENTAGE.format(health / maxHealth)} left`;
}
