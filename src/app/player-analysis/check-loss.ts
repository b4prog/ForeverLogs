import type { Ability, LossCheck } from './check';
import { isCutOff, MIN_TIME } from './check-auras';
import { EXPECTATIONS } from './expect-gain';
import type { Loss, Result } from './finding';
import { joinPeriods, measurePeriods, overlapPeriods, type Period } from './period';
import type { PlayerRecord } from './player-record';
import { gainOf, joinStaleSteps, listSteps, type ResourceStep } from './resource-step';

/** The estimate is not exact enough to tell a smaller loss. */
const MIN_AMOUNT = 0.5;

/**
 * Estimates how much got lost of all that a player had at the pull or should have got since then. The log only tells it
 * for some spells, so this compares what the player got while the bar was full with what usually comes. For rage and
 * energy, that is off by about a tenth of the loss in most tries. For mana it can be off by more, and tells too little
 * rather than too much.
 */
export function checkLoss(
  record: PlayerRecord,
  { resource, change }: LossCheck,
): Result | undefined {
  const isSteady = resource !== 'rage';
  const all = listSteps(record, resource);
  const steps = isSteady ? joinStaleSteps(all) : all;
  const time = overlapPeriods(record.active, joinPeriods(steps));
  const expect = EXPECTATIONS[resource](steps, record);
  if (!expect || measurePeriods(time) < MIN_TIME) {
    return undefined;
  }
  const limit = <T extends Amount>(amounts: T[]) => amounts.flatMap((part) => cutOff(part, time));
  const gains = steps.flatMap((step) => listGains(step, expect(step), isSteady));
  const overflows = steps.flatMap((step) => listOverflows(step, expect(step), isSteady));
  const changes = change ? listChanges(record, steps, change.auras) : [];
  const losses = [...joinLosses(limit(overflows)), ...limit(changes)]
    .filter(({ amount }) => amount >= MIN_AMOUNT)
    .sort((one, other) => one.from - other.from);
  const done = addUp(losses);
  const possible = (steps[0]?.before ?? 0) + addUp(limit(gains));
  return possible > 0 ? { value: done / possible, done, possible, losses, time } : undefined;
}

/** A part of a resource, with the time in which it came or got lost. */
type Amount = Pick<Loss, 'from' | 'to' | 'amount'>;

/** Lists what a player should have got in a step, with what the event gave. */
function listGains(step: ResourceStep, expected: number, isSteady: boolean): Amount[] {
  const { from, to, given, missed } = step;
  return [
    { from: isSteady ? from : to, to, amount: expected },
    { from: to, to, amount: given + missed },
  ];
}

/**
 * Finds what a player had no room for in a step, and since when the bar was full. What comes back steadily fills it up
 * first. Everything else comes with the event at the end.
 */
function listOverflows(step: ResourceStep, expected: number, isSteady: boolean): Loss[] {
  const { from, to, before, after, max, missed } = step;
  const lost = after >= max ? Math.max(0, expected - gainOf(step)) : 0;
  if (isSteady) {
    const start = lost > 0 ? to - Math.round((lost / expected) * (to - from)) : to;
    return [overflow(start, to, lost), overflow(to, to, missed)];
  }
  const start = before >= max && after >= max ? from : to;
  return [overflow(start, to, 0), overflow(to, to, lost + missed)];
}

function overflow(from: number, to: number, amount: number): Loss {
  return { from, to, amount, isChange: false };
}

/** Cuts off what does not count. What takes time goes on evenly. */
function cutOff<T extends Amount>(whole: T, time: readonly Period[]): T[] {
  const { from, to, amount } = whole;
  if (from === to) {
    return time.some((period) => period.from <= from && from <= period.to) ? [whole] : [];
  }
  return overlapPeriods([whole], time).map((part) => ({
    ...whole,
    ...part,
    amount: (amount * (part.to - part.from)) / (to - from),
  }));
}

/** Puts together what got lost while the bar stayed full. The losses are in the order of time. */
function joinLosses(losses: readonly Loss[]): Loss[] {
  const joined: Loss[] = [];
  for (const loss of losses) {
    const last = joined.at(-1);
    if (last && loss.from <= last.to) {
      last.to = Math.max(last.to, loss.to);
      last.amount += loss.amount;
    } else {
      joined.push({ ...loss });
    }
  }
  return joined;
}

/** Finds what each change of the stance or the form cost. Some talents save a part of it. */
function listChanges(
  record: PlayerRecord,
  steps: readonly ResourceStep[],
  { ids }: Ability,
): Loss[] {
  return record.auras
    .filter(({ spell, to }) => ids.includes(spell.id) && !isCutOff(record, to))
    .map(({ to: time }) => {
      const drops = steps
        .filter(({ from, to }) => from <= time && time <= to)
        .map((step) => -gainOf(step));
      return { from: time, to: time, amount: Math.max(0, ...drops), isChange: true };
    });
}

function addUp(amounts: readonly Amount[]): number {
  return amounts.reduce((sum, { amount }) => sum + amount, 0);
}
