import type { KnownBoss } from './mechanic';

/**
 * Finds the spells of a boss that hit the tank harder than anything else, by their ID. There are none for a boss that the
 * site does not know.
 */
export function findTankBusters(boss?: KnownBoss): ReadonlySet<number> {
  const mechanics = boss?.mechanics ?? [];
  return new Set(mechanics.flatMap(({ tankBusters = [] }) => tankBusters));
}
