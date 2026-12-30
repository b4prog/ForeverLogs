import { findSlowSpells } from '../find-slow-spells';
import { KNOWN_BOSSES } from '../known-bosses';

/** The slow spells of all bosses: the IDs of the spell and of the encounter, and the seconds that the cast takes. */
export const SLOW_CASTS = [...KNOWN_BOSSES].flatMap(([encounterId, boss]) =>
  [...findSlowSpells(boss)].map(([id, castTime]) => [id, encounterId, castTime / 1000] as const),
);
