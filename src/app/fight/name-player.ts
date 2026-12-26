import type { Fight, Player, PlayerClass } from '../combat-log/fight';
import type { FilterOption } from '../shared/filter-select';

/** The name as the game shows it. The log also has the ruleset and the region of the player. */
export function namePlayer(name?: string): string {
  return name ? name.split('-', 2).join(' ') : 'Unknown player';
}

/** The color of a class, as CSS has it. */
export function classColor(playerClass?: PlayerClass): string | undefined {
  return playerClass && `var(--${playerClass.toLowerCase()})`;
}

/** Every player that the visitor can choose, by name. Nobody could tell who a player without one is. */
export function sortNamed(players: readonly Player[]): Player[] {
  return players
    .filter(({ name }) => name !== undefined)
    .sort((player, other) => namePlayer(player.name).localeCompare(namePlayer(other.name)));
}

/** The options of a filter by player, with those who do nothing in an analysis. */
export function listPlayers({ players }: Fight): FilterOption[] {
  return sortNamed(players).map(({ guid, name }) => ({ id: guid, name: namePlayer(name) }));
}
