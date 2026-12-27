const PHYSICAL = 1;

/** The variable of `styles.css` for each school, by its bit in `Spell`. */
const COLORS: ReadonlyMap<number, string> = new Map([
  [PHYSICAL, '--physical'],
  [2, '--holy'],
  [4, '--fire'],
  [8, '--nature'],
  [16, '--frost'],
  [32, '--shadow'],
  [64, '--arcane'],
]);

/**
 * The color of the school of a spell, as CSS has it. A spell of several schools has the one of its lowest bit. What
 * has no spell is a melee hit, which is physical.
 */
export function schoolColor(school = PHYSICAL): string {
  return `var(${COLORS.get(school & -school) ?? '--physical'})`;
}
