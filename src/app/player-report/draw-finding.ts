import { formatWhole } from '../fight/format-number';
import { MarkTimeline, type State, StateTimeline, type Timeline } from '../fight/timeline';
import type { Check, CheckKind } from '../player-analysis/check';
import type { Finding, Loss } from '../player-analysis/finding';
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

/** In milliseconds. A loss can take no time at all, but it has to be wide enough to see it. */
const MIN_LOSS = 1000;

/** Shows when it happened what a finding is about. Missing if there is nothing to see. */
export function drawFinding(finding: Finding, duration: number): Timeline | undefined {
  const { check, moments = [] } = finding;
  const states = listStates(finding, duration);
  if (states) {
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

/** What a strip shows, and what the rest of the time that counts was like. */
interface Drawing {
  states: State[];
  rest: { text: string; isGood: boolean };
}

/**
 * Divides the whole fight into what was good, what was bad and what does not count. Missing if the finding is not about
 * a time.
 */
function listStates(finding: Finding, duration: number): State[] | undefined {
  const { check, time } = finding;
  if (!time) {
    return undefined;
  }
  const drawing =
    check.kind === 'loss'
      ? drawLosses(finding, check, duration)
      : drawPeriods(finding, time, duration);
  return drawing && fillFight(drawing, time, !check.isInfo, duration);
}

function drawPeriods(
  { check, periods }: Finding,
  time: readonly Period[],
  duration: number,
): Drawing | undefined {
  const texts = PERIOD_TEXTS[check.kind];
  if (!texts || !periods) {
    return undefined;
  }
  const { there, rest, isBad = false, goesOn = false } = texts;
  const present = overlapPeriods(periods, goesOn ? [{ from: 0, to: duration }] : time);
  return {
    states: present.map((period) => ({ ...period, isGood: !isBad, text: there })),
    rest: { text: rest, isGood: isBad },
  };
}

/** Shows what the player lost, and why. */
function drawLosses({ losses = [] }: Finding, check: Check<'loss'>, duration: number): Drawing {
  const states = placeLosses(losses, duration).map(({ from, to, shown }) => ({
    from,
    to,
    isGood: false,
    ...describeLosses(shown, check),
  }));
  return { states, rest: { text: 'nothing lost', isGood: true } };
}

/** A part of a strip, with the losses that it shows. */
interface LossPart extends Period {
  shown: Loss[];
}

/** Makes each loss wide enough to see it. Those that would cover each other share a part of the strip. */
function placeLosses(losses: readonly Loss[], duration: number): LossPart[] {
  const parts: LossPart[] = [];
  for (const loss of losses) {
    // There is no room after the end of the fight.
    const from = Math.min(loss.from, duration - MIN_LOSS);
    const to = Math.max(loss.to, from + MIN_LOSS);
    const last = parts.at(-1);
    if (last && from < last.to) {
      last.to = Math.max(last.to, to);
      last.shown.push(loss);
    } else {
      parts.push({ from, to, shown: [loss] });
    }
  }
  return parts;
}

/** Tells each reason, and how much it cost. */
function describeLosses(
  losses: readonly Loss[],
  { resource, change }: Check<'loss'>,
): Pick<State, 'text' | 'detail'> {
  const amounts = new Map<string, number>();
  for (const { amount, isChange } of losses) {
    const reason = change && isChange ? `change of ${change.of}` : 'full bar';
    amounts.set(reason, (amounts.get(reason) ?? 0) + amount);
  }
  const list = [...amounts.values()].map(formatWhole).join(' and ');
  return { text: [...amounts.keys()].join(' and '), detail: `about ${list} ${resource} lost` };
}

/** Adds the rest of the time that counts, and the time that does not. */
function fillFight(
  { states, rest }: Drawing,
  time: readonly Period[],
  isRated: boolean,
  duration: number,
): State[] {
  const isGood = isRated ? rest.isGood : undefined;
  const others = removePeriods(time, states).map((period) => ({ ...period, ...rest, isGood }));
  const counted = sortByStart([...states, ...others]);
  const uncounted = removePeriods([{ from: 0, to: duration }], counted).map((period) => ({
    ...period,
    text: 'does not count',
  }));
  return sortByStart([...counted, ...uncounted]);
}

function sortByStart(states: readonly State[]): State[] {
  return [...states].sort((one, other) => one.from - other.from);
}
