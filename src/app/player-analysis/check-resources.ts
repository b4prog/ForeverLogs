import { timeInFight } from '../combat-log/hit';
import { MIN_TIME } from './check-auras';
import type { FullCheck } from './check';
import type { Moment, Result } from './finding';
import { findPart, joinPeriods, measurePeriods, overlapPeriods, type Period } from './period';
import type { PlayerRecord } from './player-record';

/** As in `EnergizeEvent`. */
const COMBO_POINTS = 4;

/** In milliseconds. All of the energy comes back in this time, if nothing makes it faster. */
const ENERGY_TIME = 10_000;

/** With this part of it, the next swing gives more rage than there is room for. */
const FULL_RAGE = 0.95;

/** Only the time in which the log has the resource counts. A druid, for example, has another one in each form. */
export function checkFull(record: PlayerRecord, { resource }: FullCheck): Result | undefined {
  const amounts = findAmounts(record, resource);
  const time = overlapPeriods(record.active, joinPeriods(amounts));
  if (measurePeriods(time) < MIN_TIME) {
    return undefined;
  }
  const periods = joinPeriods(
    amounts.map(({ from, to, part }) => ({
      from: Math.min(to, from + findRest(part, resource)),
      to,
    })),
  );
  return { value: findPart(periods, time), periods, time };
}

/** How much of a resource the player had at the start of a period, from 0 to 1. */
interface Amount extends Period {
  part: number;
}

/** The log tells how much there is each time that the player does something. */
function findAmounts({ lives }: PlayerRecord, kind: FullCheck['resource']): Amount[] {
  return lives.flatMap(({ samples, end }) =>
    samples.flatMap(({ time, resource }, index) =>
      resource?.kind === kind
        ? { from: time, to: samples[index + 1]?.time ?? end, part: resource.part }
        : [],
    ),
  );
}

/** Tells how long it takes until the resource is full, in milliseconds. Rage only comes from hits. */
function findRest(part: number, kind: FullCheck['resource']): number {
  if (kind === 'energy') {
    return Math.round((1 - part) * ENERGY_TIME);
  }
  return part >= FULL_RAGE ? 0 : Infinity;
}

export function checkComboPoints({ raid, guid }: PlayerRecord): Result | undefined {
  let [possible, done] = [0, 0];
  const moments: Moment[] = [];
  for (const event of raid.fight.events) {
    if (event.kind !== 'energize' || event.target.guid !== guid) {
      continue;
    }
    const { powerType, amount, overenergize, spell } = event;
    if (powerType !== COMBO_POINTS || amount < 0) {
      continue;
    }
    possible += amount + overenergize;
    done += overenergize;
    if (overenergize > 0) {
      const time = timeInFight(event, raid.fight);
      moments.push({ time, from: time, isGood: false, spell });
    }
  }
  return possible > 0 ? { value: done / possible, done, possible, moments } : undefined;
}

/** Tells nothing about a player who was dead at the end. */
export function checkMana({ lives }: PlayerRecord): Result | undefined {
  const life = lives.at(-1);
  const resource = life?.samples.at(-1)?.resource;
  const isKnown = life && !life.hasDied && resource?.kind === 'mana';
  return isKnown ? { value: resource.part } : undefined;
}

export function checkOverhealing({ raid, guid }: PlayerRecord): Result | undefined {
  let [healing, overhealing] = [0, 0];
  for (const { player, amount, overhealing: rest = 0 } of raid.healing) {
    if (player === guid) {
      healing += amount;
      overhealing += rest;
    }
  }
  const all = healing + overhealing;
  return all > 0 ? { value: overhealing / all } : undefined;
}
