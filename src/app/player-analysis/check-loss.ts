import type { Ability, LossCheck } from './check';
import { isCutOff, MIN_TIME } from './check-auras';
import { type Expectation, EXPECTATIONS } from './expect-gain';
import type { Loss, Result } from './finding';
import { joinPeriods, measurePeriods, overlapPeriods, type Period } from './period';
import type { PlayerRecord } from './player-record';
import { gainOf, joinStaleSteps, listSteps, type ResourceStep } from './resource-step';

/** The estimate is not exact enough to tell a smaller loss. */
const MIN_AMOUNT = 0.5;

/**
 * Estimates how much got lost of all that a player had at the pull, got since then or had no room for. The log only
 * tells it for some spells, so this compares what the player got while the bar was full with what usually comes. For
 * rage and energy, that is off by about a tenth of the loss in most tries. For mana it can be off by more, and tells
 * too little rather than too much.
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
  const limit = (losses: readonly Loss[]) => losses.flatMap((loss) => cutOff(loss, time));
  const overflows = steps.flatMap((step) => listOverflows(step, expect(step), isSteady));
  const changes = change ? listChanges(record, steps, change.auras) : [];
  const losses = [...joinLosses(limit(overflows)), ...limit(changes)]
    .filter(({ amount }) => amount >= MIN_AMOUNT)
    .sort((one, other) => one.from - other.from);
  const done = addUp(losses);
  // A change of the stance costs a part of what the player had. What there was no room for comes on top of it.
  const possible = addUpGains(steps, expect, time) + addUp(losses.filter((loss) => !loss.isChange));
  return possible > 0 ? { value: done / possible, done, possible, losses, time } : undefined;
}

/**
 * Adds up what a player had in the time that counts: what was there when it began, and what came since then. What came
 * and went in a pause is no part of that, but what was left at its end is.
 */
function addUpGains(
  steps: readonly ResourceStep[],
  expect: Expectation,
  time: readonly Period[],
): number {
  let had = 0;
  let saved = steps[0]?.before ?? 0;
  for (const step of steps) {
    if (time.some(({ from, to }) => step.from < to && from < step.to)) {
      had += Math.max(0, saved) + step.given + estimateGain(step, expect(step));
      saved = 0;
    } else {
      saved += step.after - step.before;
    }
  }
  return had;
}

/**
 * Tells how much a player got in a step, besides what the event gave. What a cast really cost is not certain: one that
 * cost less than usual looks as if something came back. So after a cast, this is what should have come, unless the
 * player got more for sure. At a full bar, what is missing from that counts as lost instead.
 */
function estimateGain(step: ResourceStep, expected: number): number {
  const { after, max, spent } = step;
  const isCertain = spent === 0 || after >= max;
  return Math.max(0, isCertain ? gainOf(step) : Math.max(expected, gainOf(step) - spent));
}

/**
 * Finds what a player had no room for in a step, and since when the bar was full. What comes back steadily fills it up
 * first. Everything else comes with the event at the end.
 */
function listOverflows(step: ResourceStep, expected: number, isSteady: boolean): Loss[] {
  const { from, to, before, spent, after, max, missed } = step;
  const lost = after >= max ? Math.max(0, expected - gainOf(step)) : 0;
  if (isSteady) {
    const start = lost > 0 ? to - Math.round((lost / expected) * (to - from)) : to;
    return [overflow(start, to, lost), overflow(to, to, missed)];
  }
  const start = before - spent >= max && after >= max ? from : to;
  return [overflow(start, to, 0), overflow(to, to, lost + missed)];
}

function overflow(from: number, to: number, amount: number): Loss {
  return { from, to, amount, isChange: false };
}

/** Cuts off what does not count. What takes time goes on evenly. */
function cutOff(whole: Loss, time: readonly Period[]): Loss[] {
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

/**
 * Finds what each change of the stance or the form cost. Some talents save a part of it. If the log has no state
 * between two changes, the first one gets what both of them cost.
 */
function listChanges(
  record: PlayerRecord,
  steps: readonly ResourceStep[],
  { ids }: Ability,
): Loss[] {
  const ends = record.auras
    .filter(({ spell, to }) => ids.includes(spell.id) && !isCutOff(record, to))
    .map(({ to }) => to)
    .sort((one, other) => one - other);
  const drops = new Set(steps.filter((step) => gainOf(step) < 0));
  const changes: Loss[] = [];
  for (const time of ends) {
    const [drop] = [...drops]
      .filter(({ from, to }) => from <= time && time <= to)
      .sort((one, other) => gainOf(one) - gainOf(other));
    if (drop) {
      drops.delete(drop);
      changes.push({ from: time, to: time, amount: -gainOf(drop), isChange: true });
    }
  }
  return changes;
}

function addUp(losses: readonly Loss[]): number {
  return losses.reduce((sum, { amount }) => sum + amount, 0);
}
