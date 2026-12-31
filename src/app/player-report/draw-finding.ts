import { MarkTimeline, type State, StateTimeline, type Timeline } from '../fight/timeline';
import type { CheckKind } from '../player-analysis/check';
import type { Finding } from '../player-analysis/finding';
import { overlapPeriods, type Period, removePeriods } from '../player-analysis/period';

/** What a strip tells about a time that a finding has, and about the rest of the time that counts. */
interface PeriodTexts {
  there: string;
  rest: string;
  /** Whether it is bad if it was there. */
  isBad?: boolean;
  /** Whether it goes on in the time that does not count, such as a cooldown. */
  goesOn?: boolean;
}

/** Only for the checks that measure a time. */
const PERIOD_TEXTS: Readonly<Partial<Record<CheckKind, PeriodTexts>>> = {
  uptime: { there: 'active', rest: 'missing' },
  use: { there: 'not ready again yet', rest: 'ready, but not used', goesOn: true },
  casting: { there: 'casting', rest: 'no cast' },
  attacking: { there: 'attacking', rest: 'no attack' },
  pet: { there: 'attacking', rest: 'no attack' },
  full: { there: 'full', rest: 'not full', isBad: true },
  dead: { there: 'dead', rest: 'alive', isBad: true },
};

/** What a strip tells about a moment, next to the name of its spell. */
interface MomentTexts {
  /** Missing if that is clear. */
  good?: string;
  bad: string;
}

/** Only for the checks that find moments that were not good. */
const MOMENT_TEXTS: Readonly<Partial<Record<CheckKind, MomentTexts>>> = {
  proc: { good: 'used', bad: 'lost' },
  timing: { bad: 'at the wrong moment' },
  renewal: { bad: 'too early' },
  stoppedCasts: { good: 'finished', bad: 'stopped' },
  comboPoints: { bad: 'lost' },
};

/** Shows when it happened what a finding is about. Missing if there is nothing to see. */
export function drawFinding(finding: Finding, duration: number): Timeline | undefined {
  const { check, periods, time, moments = [] } = finding;
  const texts = PERIOD_TEXTS[check.kind];
  if (texts && periods && time) {
    const states = listStates({ periods, time, isRated: !check.isInfo }, texts, duration);
    const starts = moments.map((moment) => moment.time);
    const isEmpty = states.every(({ isGood }) => isGood === undefined);
    return isEmpty ? undefined : new StateTimeline(states, duration, starts);
  }
  const marks = moments.map(({ isGood, spell, ...times }) => ({
    ...times,
    isDone: isGood,
    text: spell?.name ?? '',
    spellId: spell?.id,
  }));
  const { good, bad = '' } = MOMENT_TEXTS[check.kind] ?? {};
  return marks.length > 0 ? new MarkTimeline(marks, bad, duration, good) : undefined;
}

interface Times {
  periods: readonly Period[];
  time: readonly Period[];
  isRated: boolean;
}

/** Divides the whole fight into what was good, what was bad and what does not count. */
function listStates(
  { periods, time, isRated }: Times,
  { there, rest, isBad = false, goesOn = false }: PeriodTexts,
  duration: number,
): State[] {
  const whole = [{ from: 0, to: duration }];
  const present = overlapPeriods(periods, goesOn ? whole : time);
  const absent = removePeriods(time, present);
  const states: State[] = [
    ...present.map((period) => ({ ...period, isGood: !isBad, text: there })),
    ...absent.map((period) => ({ ...period, isGood: isRated ? isBad : undefined, text: rest })),
  ].sort((one, other) => one.from - other.from);
  const uncounted = removePeriods(whole, states).map((period) => ({
    ...period,
    text: 'does not count',
  }));
  return [...states, ...uncounted].sort((one, other) => one.from - other.from);
}
