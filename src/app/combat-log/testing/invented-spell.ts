import type { Spell } from '../log-event';

/** Gives a spell with this name. The ID is invented, but always the same for a name. */
export function inventSpell(name: string): Spell {
  return { id: parseInt(name.replace(/\W/g, '').slice(0, 9), 36), name, school: 1 };
}
