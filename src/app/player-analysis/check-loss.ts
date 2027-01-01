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
 * too little rather than too much. What got lost without an enemy does not count. What the player got then does,
 * because it can still be of use later.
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
  const possible = addUpGains(steps, expect) + addUp(losses.filter((loss) => !loss.isChange));
  return possible > 0 ? { value: done / possible, done, possible, losses, time } : undefined;
}

/** Adds up what a player had in the whole fight: what was there at first, and what came since then. */
function addUpGains(steps: readonly ResourceStep[], expect: Expectation): number {
  return steps.reduce(
    (sum, step) => sum + step.given + estimateGain(step, expect(step)),
    steps[0]?.before ?? 0,
  );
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
 * first. Everything else comes with the event at the end. If a change of the stance cost some in between, it looks as if
 * less than nothing came. That is no overflow.
 */
function listOverflows(step: ResourceStep, expected: number, isSteady: boolean): Loss[] {
  const { from, to, before, spent, after, max, given, missed } = step;
  const lost = after >= max ? Math.max(0, expected - Math.max(0, gainOf(step))) : 0;
  if (isSteady) {
    const start = lost > 0 ? to - Math.round((lost / expected) * (to - from)) : to;
    return [overflow(start, to, lost), overflow(to, to, missed)];
  }
  // If the event could give some, the bar was not full before it.
  const start = before - spent >= max && after >= max && given === 0 ? from : to;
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
 * Finds what each change of the stance or the form cost. Some talents save a part of it. If the log has no state between
 * two changes, the last one gets what both of them cost. If there are several drops at a change, something else took the
 * smaller ones.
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
  const costs = new Map<number, number>();
  for (const step of steps) {
    const time = ends.filter((end) => step.from <= end && end <= step.to).at(-1);
    if (time !== undefined) {
      costs.set(time, Math.max(-gainOf(step), costs.get(time) ?? 0));
    }
  }
  return [...costs].map(([time, amount]) => ({ from: time, to: time, amount, isChange: true }));
}

function addUp(losses: readonly Loss[]): number {
  return losses.reduce((sum, { amount }) => sum + amount, 0);
}
