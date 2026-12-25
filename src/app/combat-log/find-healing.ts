import type { Fight } from './fight';
import { findAuthor, findHits, type Hit } from './hit';
import type { HealEvent, LogEvent, Unit } from './log-event';

/** What an event says about healing, and which unit did it. */
interface Healing extends Omit<Hit, 'time' | 'player' | 'pet' | 'source'> {
  healer?: Unit;
}

/**
 * Finds the healing of the raid until the end of the fight, on players and on anyone else.
 *
 * It counts the health that the targets got back, and the damage that shields absorbed. A shield counts
 * for the player who cast it.
 */
export function findHealing(fight: Fight): Hit[] {
  return findHits(fight, (event, history) => {
    const healing = event.time > fight.endTime ? undefined : readHealing(event);
    if (!healing) {
      return undefined;
    }
    const { healer, ...hit } = healing;
    const author = findAuthor(healer, history);
    return author && { ...author, ...hit, time: event.time - fight.startTime };
  });
}

export function readHeal(event: HealEvent) {
  const { source: healer, target, spell, overhealing, critical } = event;
  const amount = event.amount - overhealing;
  return { healer, target, spell, amount, absorbed: 0, overhealing, critical };
}

function readHealing(event: LogEvent): Healing | undefined {
  if (event.kind === 'heal') {
    return readHeal(event);
  }
  if (event.kind === 'absorb') {
    // The event tells whether the attack was critical, which a shield never is.
    const { shieldSource: healer, target, shield: spell, amount } = event;
    return { healer, target, spell, amount, absorbed: amount, critical: false };
  }
  // What a shield had left when it was renewed does not count, as on Warcraft Logs.
  if (event.type === 'SPELL_AURA_REMOVED' && event.absorb) {
    const { source: healer, target, spell, absorb: overhealing } = event;
    const nothing = { amount: 0, absorbed: 0, critical: false };
    return { healer, target, spell, ...nothing, overhealing, isLeftover: true };
  }
  return undefined;
}
