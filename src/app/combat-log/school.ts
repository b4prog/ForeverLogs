/** The schools of damage, as the bits of `Spell.school`. */
export const PHYSICAL = 1;
export const HOLY = 2;
export const FIRE = 4;
export const NATURE = 8;
export const FROST = 16;
export const SHADOW = 32;
export const ARCANE = 64;
export const MAGIC = HOLY | FIRE | NATURE | FROST | SHADOW | ARCANE;
export const ALL_SCHOOLS = PHYSICAL | MAGIC;
