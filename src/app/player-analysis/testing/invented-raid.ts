import {
  at,
  BOSS,
  hit,
  KILL,
  MAGE,
  START,
  unit,
  WARLOCK,
} from '../../combat-log/testing/invented-log';
import { readFight } from '../../combat-log/testing/read-fight';
import { analyzePlayer } from '../analyze-player';
import type { Check } from '../check';
import { FightRecord } from '../fight-record';
import type { Finding } from '../finding';
import type { Period } from '../period';
import type { Spec } from '../spec';

/** When the invented fight starts, in seconds as `at` has them. */
const PULL = 100;

/** The start of each line, which is as long as this one. */
const TIME = '12/24/2026 20:01:40.0000';

interface Changes {
  /** How the raid fights the boss. The warlock usually hits it all the time. */
  fighting?: readonly string[];
  /** How the try ends. */
  end?: string;
}

const FIGHTING = Array.from({ length: 13 }, (_, index) =>
  after(5 * index, hit(unit(WARLOCK), unit(BOSS))),
);

/** What the site knows about the invented mage. */
const SPEC: Spec = {
  playerClass: 'Mage',
  tree: 'Frost',
  role: 'damage',
  isMelee: false,
  checks: [],
};

/** Something that happened a number of seconds after the pull. */
export function after(second: number, fields: string): string {
  return at(PULL + second, fields);
}

/** Records an invented try that takes a minute. Its events can be in any order. */
export function inventRaid(
  events: readonly string[],
  { fighting = FIGHTING, end = KILL }: Changes = {},
): FightRecord {
  const lines = [...fighting, ...events].sort((line, other) => timeOf(line) - timeOf(other));
  return new FightRecord(readFight(after(0, START), ...lines, after(60, end)).fight);
}

function timeOf(line: string): number {
  return Date.parse(`${line.slice(0, TIME.length)}Z`);
}

/** Runs a single check for the mage, as if a specialization only had this one. */
export function runCheck(
  check: Check,
  raid: FightRecord,
  changes: Partial<Spec> = {},
): Finding | undefined {
  const findings = analyzePlayer(raid, MAGE, { ...SPEC, checks: [check], ...changes });
  return findings.find((finding) => finding.check === check);
}

/** Gives the start and the end of each period in seconds, which are easier to read. */
export function inSeconds(periods?: readonly Period[]): number[][] | undefined {
  return periods?.map(({ from, to }) => [from / 1000, to / 1000]);
}
