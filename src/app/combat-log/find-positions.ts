import type { Fight } from './fight';
import type { UnitState } from './log-event';
import { isPlayer } from './unit';

/** Finds where the players were. The log tells it when something happens to them or when they do something. */
export function findPositions(fight: Fight): Pick<UnitState, 'x' | 'y'>[] {
  return fight.events.flatMap((event) => {
    if (!('state' in event) || !isPlayer(event.state.guid)) {
      return [];
    }
    const { x, y } = event.state;
    return [{ x, y }];
  });
}
