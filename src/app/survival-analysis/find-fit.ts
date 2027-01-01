import type { MissType } from '../combat-log/log-event';
import { ALL_SCHOOLS, MAGIC, PHYSICAL } from '../combat-log/school';
import type { DefenseEffect, EffectKind } from '../defenses/defense';
import type { Impact } from './find-impacts';

/**
 * Whether something works against a hit. It is `unsure` if the log does not tell enough about the hit, such as whether
 * an attack can be parried.
 */
export type Fit = 'yes' | 'unsure' | 'no';

/** In which ways players avoided an ability in this fight. It tells what is possible. */
export type Avoided = ReadonlySet<MissType>;

/** What `findFit` needs to know of an attack. */
export type Attack = Pick<Impact, 'kind' | 'school' | 'spell' | 'avoidedBy'>;

type Rule = (attack: Attack, avoided: Avoided, effect: DefenseEffect) => Fit;

const ALWAYS: Rule = () => 'yes';
const NEVER: Rule = () => 'no';

/** For what works against a school of damage, whatever the attack is. */
const BY_SCHOOL: Rule = (attack) => (attack.kind === 'environment' ? 'unsure' : 'yes');

/** If damage went through, the attack could be one that ignores this. */
const IMMUNITY: Rule = ({ school, avoidedBy }, _, { schools = ALL_SCHOOLS }) => {
  if ((school & ~schools) !== 0) {
    return 'no';
  }
  return avoidedBy === 'IMMUNE' ? 'yes' : 'unsure';
};

/** Armor does nothing against a bleed or a fall. */
const ARMOR: Rule = ({ kind, school }) => {
  if (school !== PHYSICAL || kind === 'tick' || kind === 'environment') {
    return 'no';
  }
  return kind === 'reflected' ? 'unsure' : 'yes';
};

const RESISTANCE: Rule = ({ kind, school }, _, { schools = MAGIC }) =>
  kind !== 'environment' && (school & schools & MAGIC) !== 0 ? 'yes' : 'no';

/**
 * For what only works against an attack with a weapon. The log does not tell whether a special attack is one. The proof
 * is that somebody avoided this ability in this way, and `shot` tells whether it works against a shot.
 */
function againstWeapons(proof: MissType | undefined, shot: Fit): Rule {
  return ({ kind, school }, avoided) => {
    if (kind === 'blow') {
      return 'yes';
    }
    if (kind === 'shot') {
      return shot;
    }
    if (kind !== 'spell') {
      return 'no';
    }
    if (proof && avoided.has(proof)) {
      return 'yes';
    }
    return school === PHYSICAL ? 'unsure' : 'no';
  };
}

const RULES: Readonly<Record<EffectKind, Rule>> = {
  lessDamage: BY_SCHOOL,
  absorb: BY_SCHOOL,
  immunity: IMMUNITY,
  armor: ARMOR,
  block: againstWeapons('BLOCK', 'yes'),
  blockValue: againstWeapons('BLOCK', 'yes'),
  spellBlock: ({ kind, school }, avoided) => {
    if (kind !== 'spell' || school === PHYSICAL) {
      return 'no';
    }
    return avoided.has('BLOCK') ? 'yes' : 'unsure';
  },
  dodge: againstWeapons('DODGE', 'unsure'),
  parry: againstWeapons('PARRY', 'no'),
  defense: againstWeapons(undefined, 'yes'),
  misses: againstWeapons(undefined, 'yes'),
  resistance: RESISTANCE,
  reflect: ({ kind, school }, _, { schools = MAGIC }) =>
    kind === 'spell' && (school & schools & MAGIC) !== 0 ? 'unsure' : 'no',
  transfer: BY_SCHOOL,
  maxHealth: ALWAYS,
  attackPower: againstWeapons(undefined, 'no'),
  disarm: againstWeapons(undefined, 'no'),
  attackSpeed: NEVER,
  heal: NEVER,
  regeneration: NEVER,
  moreHealing: NEVER,
  secondLife: NEVER,
  // It also keeps a player from getting stunned or scared, which the log has as an attack without an effect.
  freedom: ({ avoidedBy }) => (avoidedBy === 'IMMUNE' ? 'unsure' : 'no'),
  escape: NEVER,
  moreDamage: BY_SCHOOL,
  fasterAttacks: NEVER,
  lessArmor: ARMOR,
  lessResistance: RESISTANCE,
  lessHealing: NEVER,
  healthCost: NEVER,
  lockout: NEVER,
};

/** Tells whether a part of a defense works against an attack, if the player or the attacker had it then. */
export function findFit(effect: DefenseEffect, attack: Attack, avoided: Avoided): Fit {
  if (!isMeantFor(effect, attack)) {
    return 'no';
  }
  const fit = RULES[effect.kind](attack, avoided, effect);
  // What moved from somebody else already had the protection of that player.
  const isUnsure = attack.kind === 'shared' && effect.kind !== 'maxHealth';
  return fit === 'yes' && isUnsure ? 'unsure' : fit;
}

function isMeantFor(
  { schools = ALL_SCHOOLS, isRanged, spells }: DefenseEffect,
  { kind, school, spell }: Attack,
): boolean {
  const isOtherSpell = spells !== undefined && !(spell && spells.includes(spell.id));
  return (school & schools) !== 0 && !isOtherSpell && (!isRanged || kind === 'shot');
}

/** Tells which fit is the better one. */
export function findBestFit(fits: readonly Fit[]): Fit {
  if (fits.includes('yes')) {
    return 'yes';
  }
  return fits.includes('unsure') ? 'unsure' : 'no';
}
