import type { Player } from '../combat-log/fight';

/** The name as the game shows it. The log also has the ruleset and the region of the player. */
export function namePlayer(player?: Player): string {
  return player?.name?.split('-', 2).join(' ') ?? 'Unknown player';
}
