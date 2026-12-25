/** The name as the game shows it. The log also has the ruleset and the region of the player. */
export function namePlayer(name?: string): string {
  return name?.split('-', 2).join(' ') ?? 'Unknown player';
}
