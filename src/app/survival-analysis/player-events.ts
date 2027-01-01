import type { Fight } from '../combat-log/fight';
import { type Instant, timeInFight } from '../combat-log/hit';
import type { LogEvent } from '../combat-log/log-event';
import { isPlayer } from '../combat-log/unit';

/** An event of the log, and when it happened. */
export interface PlayerEvent extends Instant {
  event: LogEvent;
}

/**
 * Finds the events about each player, by GUID and in the order of the log: what somebody did to the player, and what
 * shows the state of the player. So nothing has to read the whole fight again for the next player.
 */
export function groupEvents(fight: Fight): Map<string, PlayerEvent[]> {
  const groups = new Map<string, PlayerEvent[]>();
  fight.events.forEach((event, index) => {
    const entry = { event, time: timeInFight(event, fight), index };
    for (const guid of listPlayers(event)) {
      const group = groups.get(guid) ?? [];
      group.push(entry);
      groups.set(guid, group);
    }
  });
  return groups;
}

function listPlayers(event: LogEvent): Set<string> {
  const target = 'target' in event ? event.target?.guid : undefined;
  const subject = 'state' in event ? event.state.guid : undefined;
  return new Set([target ?? '', subject ?? ''].filter(isPlayer));
}
