import { timeInFight } from '../combat-log/hit';
import type { Moment, Result } from './finding';
import type { PlayerRecord } from './player-record';

/** As in `EnergizeEvent`. */
const COMBO_POINTS = 4;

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
