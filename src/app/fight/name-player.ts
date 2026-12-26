import type { Fight, PlayerClass } from '../combat-log/fight';
import type { FilterOption } from '../shared/filter-select';

/** The name as the game shows it. The log also has the ruleset and the region of the player. */
export function namePlayer(name?: string): string {
  return name ? name.split('-', 2).join(' ') : 'Unknown player';
}

/** The color of a class, as CSS has it. */
export function classColor(playerClass?: PlayerClass): string | undefined {
  return playerClass && `var(--${playerClass.toLowerCase()})`;
}

/** Every player that the visitor can choose, even those who do nothing in an analysis. */
export function listPlayers({ players }: Fight): FilterOption[] {
  return players
    .filter(({ name }) => name !== undefined)
    .map(({ guid, name }) => ({ id: guid, name: namePlayer(name) }))
    .sort((player, other) => player.name.localeCompare(other.name));
}
