import type { Fight } from '../combat-log/fight';
import { type Death, hadHealth, isAboutSpirit } from '../combat-log/find-deaths';
import type { Instant } from '../combat-log/hit';
import type { Spell, Unit } from '../combat-log/log-event';
import type { Period } from '../player-analysis/period';
import type { PlayerEvent } from './player-events';

/** Somebody offered a dead player to come back to life. It does not tell whether the player accepted. */
export interface Offer extends Instant {
  spell: Spell;
  source?: Unit;
}

/** A time in which a player was alive. */
export interface PlayerLife {
  /**
   * The pull, or the first event that shows the player alive again, which can be up to 6 seconds late. It is the same
   * as `to` if the player died again before the log showed them alive.
   */
  from: Instant;
  /** The death, or the end of the fight. */
  to: Instant;
  /** Missing if the player was still alive at the end. */
  death?: Death;
  /** What the player could have come back with. There are none for a Soulstone, and in the first life. */
  offers: readonly Offer[];
}

const AT_PULL: Instant = { time: 0, index: -1 };

/**
 * Finds the lives of a player, in the order of time. The deaths are those of this player alone.
 *
 * No event tells that a player came back. A cast such as Rebirth only is an offer, so a new life starts with the first
 * event that shows some health.
 */
export function findLives(
  fight: Fight,
  events: readonly PlayerEvent[],
  deaths: readonly Death[],
): PlayerLife[] {
  const lives: PlayerLife[] = [];
  let start: Pick<PlayerLife, 'from' | 'offers'> | undefined = { from: AT_PULL, offers: [] };
  for (const death of deaths) {
    lives.push({ ...(start ?? { from: death, offers: [] }), to: death, death });
    start = findReturn(fight, events, death);
  }
  if (start) {
    const to = { time: fight.endTime - fight.startTime, index: fight.events.length };
    lives.push({ ...start, to });
  }
  return lives;
}

function findReturn(
  fight: Fight,
  events: readonly PlayerEvent[],
  death: Death,
): Pick<PlayerLife, 'from' | 'offers'> | undefined {
  const later = events.filter(({ index }) => index > death.index);
  const isBack = ({ event, time }: PlayerEvent) =>
    'state' in event &&
    event.state.guid === death.player &&
    hadHealth(event) &&
    !isAboutSpirit(event, time - death.time, fight);
  const first = later.find(isBack);
  return (
    first && {
      from: { time: first.time, index: first.index },
      offers: findOffers(later.filter(({ index }) => index < first.index)),
    }
  );
}

/** Finds the offers to bring somebody back among the events about that player. */
export function findOffers(events: readonly PlayerEvent[]): Offer[] {
  return events.flatMap(({ event, time, index }) =>
    event.kind === 'resurrect' ? { time, index, spell: event.spell, source: event.source } : [],
  );
}

/** Tells when the player was dead, until the end of the fight or until the log shows the player alive again. */
export function findDeadPeriods(lives: readonly PlayerLife[], duration: number): Period[] {
  return lives.flatMap(({ death }, index) =>
    death ? { from: death.time, to: lives[index + 1]?.from.time ?? duration } : [],
  );
}
