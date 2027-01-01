import type { Params } from '@angular/router';
import type { Death } from '../combat-log/find-deaths';
import { writeRange } from '../fight/time-range';
import { rangeAroundDeath } from './time-window';

/**
 * What the address needs to open the seconds around a death in this view, with the hit that killed if the log knows it.
 * The ID is the position of the death among all those of the fight, and the duration is that of the fight in milliseconds.
 */
export function linkToDeath(death: Death, id: string, duration: number): Params {
  const { player, time, killingBlow } = death;
  return {
    show: 'survivability',
    player,
    death: id,
    hit: killingBlow.kind === 'damage' ? killingBlow.index : null,
    by: null,
    ...writeRange(rangeAroundDeath(time, duration), duration),
  };
}
