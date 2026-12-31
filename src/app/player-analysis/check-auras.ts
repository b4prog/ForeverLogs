import type { AuraSpan } from '../combat-log/find-auras';
import { BOLTS, type Cast } from '../combat-log/find-casts';
import type {
  Ability,
  BuffCondition,
  ProcCheck,
  RenewalCheck,
  TargetCondition,
  UptimeCheck,
} from './check';
import type { Moment, Result } from './finding';
import { findPart, joinPeriods, measurePeriods, type Period } from './period';
import { findUses, measureDuration, type PlayerRecord } from './player-record';

/** In milliseconds. A part of a shorter time tells nothing. */
export const MIN_TIME = 10_000;

/** In milliseconds. The log can have the end of a buff this long after the cast that used it. */
const MAX_DELAY = 100;

/**
 * In milliseconds. A channel uses a buff at its start. If the log only has its bolts, the first one comes this much
 * later at most.
 */
const MAX_FIRST_BOLT = 1200;

export function checkUptime(record: PlayerRecord, check: UptimeCheck): Result | undefined {
  const spans = findSpans(record, check);
  const time = record.active;
  if (!isAbout(record, check, spans) || measurePeriods(time) < MIN_TIME) {
    return undefined;
  }
  const periods = joinPeriods(spans.flatMap((span) => listPeriods(span, check.stacks ?? 1)));
  return { value: findPart(periods, time), periods, time };
}

/** Whether it tells something about the player: see `UptimeCheck`. */
function isAbout(
  { guid }: PlayerRecord,
  { isShared, isOptional }: UptimeCheck,
  spans: readonly AuraSpan[],
): boolean {
  if (isShared) {
    return spans.some(({ source }) => source?.guid === guid);
  }
  return !isOptional || spans.length > 0;
}

function findSpans({ raid, auras, given }: PlayerRecord, check: UptimeCheck): AuraSpan[] {
  const { aura, on, isShared = false } = check;
  if (on === 'player') {
    return auras.filter(hasAura(aura));
  }
  const isOnEnemy = on === 'enemy';
  const spans = isShared ? raid.auras : given;
  return spans.filter((span) => span.isOnEnemy === isOnEnemy && hasAura(aura)(span));
}

function hasAura({ ids }: Ability): (span: AuraSpan) => boolean {
  return ({ spell }) => ids.includes(spell.id);
}

/** Finds when an aura had enough stacks. */
function listPeriods({ to, stacks }: AuraSpan, atLeast: number): Period[] {
  return stacks.flatMap(({ time, count }, index) =>
    count >= atLeast ? { from: time, to: stacks[index + 1]?.time ?? to } : [],
  );
}

/** Whether the player had a buff at a time, with enough stacks. Also at the moment when it ends. */
export function hasBuffAt(
  { auras }: PlayerRecord,
  { aura, stacks = 1 }: BuffCondition,
  time: number,
): boolean {
  return isThereAt(auras.filter(hasAura(aura)), stacks, time);
}

/** Whether something that the player cast was on a target at a time, with enough stacks. */
export function isOnTarget(
  { given }: PlayerRecord,
  { aura, stacks = 1 }: TargetCondition,
  guid: string,
  time: number,
): boolean {
  const spans = given.filter(({ target }) => target.guid === guid);
  return isThereAt(spans.filter(hasAura(aura)), stacks, time);
}

function isThereAt(spans: readonly AuraSpan[], stacks: number, time: number): boolean {
  return spans.some((span) =>
    listPeriods(span, stacks).some(({ from, to }) => from <= time && time <= to),
  );
}

export function checkProc(record: PlayerRecord, check: ProcCheck): Result | undefined {
  const uses = findUses(record, check.usedBy);
  const list = check.isKept ? listKept : listUsedUp;
  const moments = record.auras
    .filter(hasAura(check.aura))
    .flatMap((span) => list(record, span, uses));
  return moments.length > 0 ? countGood(moments) : undefined;
}

/** Each time that the player gets the buff counts, also if the player still had it from before. */
function listUsedUp(record: PlayerRecord, span: AuraSpan, uses: readonly Cast[]): Moment[] {
  const { spell, from, to, renewals } = span;
  const starts = [from, ...renewals];
  const lost = renewals.map((time, index) => ({
    time,
    from: starts[index] ?? from,
    isGood: false,
    spell,
  }));
  const isUsed = uses.some((use) => endsBuff(use, to));
  const last = { time: to, from: starts.at(-1) ?? from, isGood: isUsed, spell };
  return isUsed || !isCutOff(record, to) ? [...lost, last] : lost;
}

/** Whether a cast used up the buff that ended at this time. */
function endsBuff({ time, spell }: Cast, end: number): boolean {
  const delay = BOLTS.has(spell.id) ? MAX_FIRST_BOLT : MAX_DELAY;
  return end - MAX_DELAY <= time && time <= end + delay;
}

/** A buff that a cast does not use up only counts once, however often it was renewed. It helps a cast that starts. */
function listKept(
  record: PlayerRecord,
  { spell, from, to }: AuraSpan,
  uses: readonly Cast[],
): Moment[] {
  const use = uses.find((cast) => from <= cast.from && cast.from <= to);
  const moment = { time: use?.time ?? to, from, isGood: use !== undefined, spell };
  return use || !isCutOff(record, to) ? [moment] : [];
}

/** Whether the player died then, or whether the fight was over. */
export function isCutOff({ raid, lives }: PlayerRecord, time: number): boolean {
  return (
    time >= raid.duration ||
    lives.some(({ end, hasDied }) => hasDied && Math.abs(end - time) <= MAX_DELAY)
  );
}

export function countGood(moments: readonly Moment[]): Result {
  const sorted = [...moments].sort((one, other) => one.time - other.time);
  const done = moments.filter(({ isGood }) => isGood).length;
  return { value: done / moments.length, done, possible: moments.length, moments: sorted };
}

export function checkRenewals(record: PlayerRecord, check: RenewalCheck): Result | undefined {
  const { aura, duration, rest } = check;
  const usual = measureDuration(record, duration);
  const moments = record.given.filter(hasAura(aura)).flatMap(({ spell, from, renewals }) => {
    const times = [from, ...renewals];
    return times.map((time, index) => {
      const last = times[index - 1];
      const left = last === undefined ? 0 : last + usual - time;
      return { time, from: time, isGood: left <= 1000 * rest, spell };
    });
  });
  if (moments.length === 0) {
    return undefined;
  }
  const { value, done = 0, ...result } = countGood(moments);
  return { ...result, value: 1 - value, done: moments.length - done };
}
