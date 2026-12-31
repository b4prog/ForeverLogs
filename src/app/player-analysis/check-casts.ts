import { AUTO_SHOT, type Cast } from '../combat-log/find-casts';
import type { AttackingCheck, Condition, TimingCheck, UseCheck } from './check';
import { isPet } from '../combat-log/unit';
import { assertNever } from '../shared/assert-never';
import { countGood, hasBuffAt, isOnTarget, MIN_TIME } from './check-auras';
import type { Moment, Result } from './finding';
import { findPart, joinPeriods, measurePeriods, overlapPeriods, type Period } from './period';
import { findUses, measureDuration, type PlayerRecord } from './player-record';

/** In milliseconds. After most spells, a player cannot cast anything else for this long. */
const GLOBAL_COOLDOWN = 1500;

/** In milliseconds. Right before the end, nobody has to use what just became ready. */
const MIN_REST = 3000;

/**
 * The part of a cooldown that is enough as a delay. Nobody uses something with a long cooldown in the first second, and
 * its effect also takes some time.
 */
const MAX_DELAY_PART = 1 / 6;

/**
 * How long a channel on the ground takes, in milliseconds and by the ID of each rank. The log does not tell when it
 * ends, because it gives nobody an aura: see `findChannelEnds`.
 */
const GROUND_CHANNELS: ReadonlyMap<number, number> = new Map([
  // Blizzard, Rain of Fire, Volley, Hurricane and Tranquility.
  ...[10, 6141, 8427, 10185, 10186, 10187].map((id) => [id, 8000] as const),
  ...[5740, 6219, 11677, 11678].map((id) => [id, 8000] as const),
  ...[1510, 14294, 14295].map((id) => [id, 6000] as const),
  ...[16914, 17401, 17402].map((id) => [id, 10_000] as const),
  ...[740, 8918, 9862, 9863].map((id) => [id, 10_000] as const),
]);

/** The log has these as casts too, but they are only buffs that a player gets: Missile Barrage and Maelstrom Ready! */
const BUFFS: ReadonlySet<number> = new Set([400589, 408501]);

/** In milliseconds. A swing or a shot can come this much later than usual, such as after a dodged one. */
const MAX_SWING_DELAY = 1000;

/** In milliseconds. A pet that did not hit anything for longer was away, or dead. */
const MAX_PET_PAUSE = 6000;

/** In milliseconds. Only `LONG_CASTS` take longer. */
const MAX_CAST_TIME = 4000;

/** The IDs of each rank of Pyroblast and Soul Fire. */
const LONG_CASTS: ReadonlySet<number> = new Set([
  ...[11366, 12505, 12522, 12523, 12524, 12525, 12526, 18809],
  ...[6353, 17924],
]);

/** In milliseconds. They take six seconds, and longer if a hit delays them. */
const MAX_LONG_CAST_TIME = 6500;

/** In milliseconds. The log can have what a spell for an area hits this long after the cast. */
const MAX_HIT_DELAY = 100;

/** With fewer of them, nobody can tell how fast a player usually swings. */
const MIN_SWINGS = 10;

export function checkUses(record: PlayerRecord, check: UseCheck): Result | undefined {
  const moments = findUses(record, check.ability).map((cast) => describeCast(cast, true));
  const cooldown = measureDuration(record, check.cooldown);
  const time = findTime(record, check, cooldown);
  const possible = Math.max(moments.length, countPossible(time, cooldown));
  if (possible === 0) {
    return undefined;
  }
  const value = moments.length / possible;
  // It can be ready again earlier, such as after Preparation.
  const periods = moments.map(({ time: from }, index) => ({
    from,
    to: Math.min(from + cooldown, moments[index + 1]?.time ?? record.raid.duration),
  }));
  return { value, done: moments.length, possible, moments, periods, time };
}

/** Finds when the player should use an ability, if it has no cooldown then. A small delay is no mistake. */
function findTime(
  { raid, attacked, active }: PlayerRecord,
  { below, whileAttacked }: UseCheck,
  cooldown: number,
): Period[] {
  const time = whileAttacked ? attacked : active;
  const usable = below === undefined ? time : overlapPeriods(raid.findLowHealth(below), time);
  const delay = Math.max(MIN_REST, Math.round(MAX_DELAY_PART * cooldown));
  const end = (usable.at(-1)?.to ?? 0) - delay;
  return overlapPeriods(usable, [{ from: 0, to: end }]);
}

/** Tells how often a player can use something in this time. */
export function countPossible(time: readonly Period[], cooldown: number): number {
  let [count, ready] = [0, 0];
  for (const { from, to } of time) {
    const first = Math.max(from, ready);
    const rest = to - first;
    if (rest >= 0) {
      const uses = 1 + Math.floor(rest / cooldown);
      count += uses;
      ready = first + uses * cooldown;
    }
  }
  return count;
}

function describeCast({ time, from, spell }: Cast, isGood: boolean): Moment {
  return { time, from, isGood, spell };
}

export function checkTiming(record: PlayerRecord, check: TimingCheck): Result | undefined {
  const moments = findUses(record, check.ability).map((cast) =>
    describeCast(
      cast,
      check.when.some((condition) => isMet(record, cast, condition)),
    ),
  );
  return moments.length > 0 ? countGood(moments) : undefined;
}

/** A buff only matters when the cast starts. What is on the target can still come until the cast ends. */
function isMet(record: PlayerRecord, cast: Cast, condition: Condition): boolean {
  switch (condition.kind) {
    case 'buff':
      return hasBuffAt(record, condition, cast.from);
    case 'target':
      return findTargets(record, cast).some((guid) =>
        isOnTarget(record, condition, guid, cast.time),
      );
    case 'comboPoints':
      return (cast.comboPoints ?? 0) >= condition.points;
    default:
      return assertNever(condition);
  }
}

/** Finds whom a cast was for. The log only tells whom a spell for an area hit: see `CastEvent`. */
function findTargets({ raid, guid }: PlayerRecord, { target, spell, time }: Cast): string[] {
  if (target) {
    return [target.guid];
  }
  const hits = raid.damage.filter((hit) => hit.player === guid && hit.spell?.id === spell.id);
  return hits
    .filter((hit) => time <= hit.time && hit.time <= time + MAX_HIT_DELAY)
    .flatMap((hit) => hit.target?.guid ?? []);
}

export function checkCasting(record: PlayerRecord): Result | undefined {
  const { casts, active: time } = record;
  if (measurePeriods(time) < MIN_TIME) {
    return undefined;
  }
  const spells = casts.filter((cast) => (cast.isFinished || cast.interrupt) && keepsBusy(cast));
  const periods = joinPeriods(
    spells.map((cast) => ({ from: cast.from, to: findEnd(record, cast) })),
  );
  return { value: findPart(periods, time), periods, time };
}

/**
 * Tells until when a cast kept the player busy. After an interrupted cast, they can start the next one at once. If the
 * log misses the start of a cast that an enemy interrupted, `findCasts` can take an earlier one for it. So an interrupt
 * alone does not tell that a cast was a channel, and no cast counts for longer than it can take.
 */
function findEnd(record: PlayerRecord, cast: Cast): number {
  const { from, time, isFinished, interrupt } = cast;
  if (interrupt && !isFinished) {
    return Math.min(interrupt.time, from + findMaxTime(cast));
  }
  return Math.max(from + GLOBAL_COOLDOWN, time, findChannelEnd(record, cast));
}

/** Whether the player cannot cast anything else meanwhile. */
function keepsBusy({ spell }: Cast): boolean {
  return spell.id !== AUTO_SHOT && !BUFFS.has(spell.id);
}

/** Tells when a channel ended, or gives 0 for another cast. */
function findChannelEnd({ raid, casts }: PlayerRecord, cast: Cast): number {
  const length = GROUND_CHANNELS.get(cast.spell.id);
  if (length === undefined) {
    return raid.channelEnds.get(cast) ?? 0;
  }
  const next = casts.find(({ from, spell }) => from > cast.time && !BUFFS.has(spell.id));
  return Math.min(cast.time + length, next?.from ?? Infinity, cast.interrupt?.time ?? Infinity);
}

/** An interrupt is no mistake of the player. A cast that a death cut off does not count at all. */
export function checkStoppedCasts(record: PlayerRecord): Result | undefined {
  const cutOff = findCutOff(record);
  const moments = record.casts
    .filter((cast) => (!cast.isFinished || cast.from < cast.time) && !cutOff.has(cast))
    .map((cast) => describeCast(cast, cast.isFinished || cast.interrupt !== undefined));
  if (moments.length === 0) {
    return undefined;
  }
  const { value, done = 0, ...result } = countGood(moments);
  return { ...result, value: 1 - value, done: moments.length - done };
}

/** Finds what the player was casting at each death, as far as the log can tell. */
function findCutOff({ casts, lives }: PlayerRecord): Set<Cast> {
  const deaths = lives.filter(({ hasDied }) => hasDied);
  return new Set(
    deaths.flatMap(({ end }) => {
      const last = casts.filter((cast) => cast.from <= end && keepsBusy(cast)).at(-1);
      return last && !last.isFinished && end - last.from <= findMaxTime(last) ? last : [];
    }),
  );
}

/** Tells how long a cast can take, in milliseconds. */
function findMaxTime({ spell }: Cast): number {
  return LONG_CASTS.has(spell.id) ? MAX_LONG_CAST_TIME : MAX_CAST_TIME;
}

export function checkAttacking(record: PlayerRecord, check: AttackingCheck): Result | undefined {
  const { raid, guid, casts, active: time } = record;
  const shots = casts.filter(({ spell }) => spell.id === AUTO_SHOT).map((shot) => shot.time);
  const times = check.isShooting ? shots : (raid.swings.get(guid) ?? []);
  if (times.length < MIN_SWINGS || measurePeriods(time) < MIN_TIME) {
    return undefined;
  }
  const pause = findUsualPause(times) + MAX_SWING_DELAY;
  // The next shot waits for a cast.
  const waits = check.isShooting ? casts.filter(({ spell }) => spell.id !== AUTO_SHOT) : [];
  const periods = joinPeriods([
    ...times.map((from) => ({ from, to: from + pause })),
    ...waits.map((cast) => ({ from: cast.from, to: cast.time + MAX_SWING_DELAY })),
  ]);
  return { value: findPart(periods, time), periods, time };
}

/** Half of the pauses are not longer than this one. */
function findUsualPause(times: readonly number[]): number {
  const pauses = times.slice(1).map((time, index) => time - (times[index] ?? time));
  return pauses.sort((pause, other) => pause - other)[Math.floor(pauses.length / 2)] ?? 0;
}

export function checkPet({ raid, guid, active: time }: PlayerRecord): Result | undefined {
  if (measurePeriods(time) < MIN_TIME) {
    return undefined;
  }
  const hits = raid.damage.filter(({ player, pet }) => player === guid && pet && isPet(pet.guid));
  const periods = joinPeriods(
    hits.map((hit) => ({ from: hit.time, to: hit.time + MAX_PET_PAUSE })),
  );
  return { value: findPart(periods, time), periods, time };
}
