import {
  ALL_SCHOOLS,
  ARCANE,
  FIRE,
  FROST,
  HOLY,
  MAGIC,
  NATURE,
  PHYSICAL,
  SHADOW,
} from '../combat-log/school';
import { formatWhole } from '../fight/format-number';
import type { Defense, DefenseEffect, EffectKind, Origin, RiskKind } from './defense';

const SCHOOLS: readonly (readonly [bit: number, name: string])[] = [
  [PHYSICAL, 'physical'],
  [HOLY, 'holy'],
  [FIRE, 'fire'],
  [NATURE, 'nature'],
  [FROST, 'frost'],
  [SHADOW, 'shadow'],
  [ARCANE, 'arcane'],
];

/** Names the schools of a spell, as in "fire and frost". Gives nothing if it has none. */
export function nameSchools(schools: number): string {
  if (schools === ALL_SCHOOLS) {
    return 'any';
  }
  if (schools === MAGIC) {
    return 'magic';
  }
  const names = SCHOOLS.filter(([bit]) => (schools & bit) !== 0).map(([, name]) => name);
  const last = names.pop() ?? '';
  return names.length > 0 ? `${names.join(', ')} and ${last}` : last;
}

const RISKS: Readonly<Record<RiskKind, true>> = {
  moreDamage: true,
  fasterAttacks: true,
  lessArmor: true,
  lessResistance: true,
  lessHealing: true,
  healthCost: true,
  lockout: true,
};

/** Whether it rather puts a player at risk. What it does first decides, as `Defense.effects` tells. */
export function isRisk({ effects }: Pick<Defense, 'effects'>): boolean {
  const [main] = effects;
  return main !== undefined && isRiskKind(main.kind);
}

export function isRiskKind(kind: EffectKind): kind is RiskKind {
  return kind in RISKS;
}

/** The families of the catalog, which put together what players think of together. */
export const FAMILIES = [
  'Active mitigation',
  'Personal cooldowns',
  'External and raid protection',
  'Items and equipment',
  'Consumables',
  'Other abilities',
  'Attacker debuffs',
  'Risks',
] as const;

export type Family = (typeof FAMILIES)[number];

const GEAR: ReadonlySet<Origin> = new Set<Origin>(['item', 'set', 'enchantment']);

export function findFamily(defense: Defense): Family {
  const { origin, scope, activation } = defense;
  if (isRisk(defense)) {
    return 'Risks';
  }
  if (scope === 'attacker') {
    return 'Attacker debuffs';
  }
  if (origin === 'consumable') {
    return 'Consumables';
  }
  if (GEAR.has(origin)) {
    return 'Items and equipment';
  }
  if (scope !== 'self') {
    return 'External and raid protection';
  }
  if (activation === 'rotation') {
    return 'Active mitigation';
  }
  return activation === 'cooldown' ? 'Personal cooldowns' : 'Other abilities';
}

/** The parts of a sentence about an effect. */
interface Words {
  /** Such as "20% " or "735 ". Empty if the data of the game does not tell. */
  amount: string;
  /** Such as "fire damage". */
  damage: string;
  /** Such as "fire". */
  school: string;
  /** Whether the damage is that of the enemy or that of the player. */
  done: string;
}

const TEXTS: Readonly<Record<EffectKind, (words: Words) => string>> = {
  lessDamage: ({ amount, damage, done }) => `${amount}less ${damage} ${done}`,
  absorb: ({ amount, damage }) => `absorbs ${amount}${damage}`,
  immunity: ({ damage }) => `immune to ${damage}`,
  armor: ({ amount }) => `${amount}more armor`,
  block: ({ amount }) => `${amount}more chance to block`,
  blockValue: ({ amount }) => `${amount}more block value`,
  spellBlock: () => 'can block spells',
  dodge: ({ amount }) => `${amount}more chance to dodge`,
  parry: ({ amount }) => `${amount}more chance to parry`,
  defense: ({ amount }) => `${amount}more defense`,
  misses: ({ amount }) => `attacks miss ${amount}more often`,
  resistance: ({ amount, school }) => `${amount}more ${school} resistance`,
  reflect: ({ school }) => `reflects ${school} spells`,
  transfer: ({ amount, damage }) => `moves ${amount}${damage} to somebody else`,
  maxHealth: ({ amount }) => `${amount}more maximum health`,
  attackPower: ({ amount }) => `${amount}less attack power`,
  disarm: () => 'takes the weapon away',
  attackSpeed: ({ amount }) => `${amount}more time between attacks`,
  heal: ({ amount }) => `heals ${amount}`.trim(),
  regeneration: () => 'heals over time',
  moreHealing: ({ amount }) => `${amount}more healing received`,
  secondLife: () => 'brings back to life',
  freedom: () => 'frees from control',
  escape: () => 'makes enemies lose interest',
  moreDamage: ({ amount, damage, done }) => `${amount}more ${damage} ${done}`,
  fasterAttacks: ({ amount }) => `attacks ${amount}faster`,
  lessArmor: ({ amount }) => `${amount}less armor`,
  lessResistance: ({ amount, school }) => `${amount}less ${school} resistance`,
  lessHealing: ({ amount }) => `${amount}less healing received`,
  healthCost: () => 'costs health',
  lockout: () => 'keeps the same protection away for now',
};

/** Puts all that a defense does into words, such as "20% less physical damage taken". */
export function describeEffects({ effects, scope }: Pick<Defense, 'effects' | 'scope'>): string {
  const done = scope === 'attacker' ? 'done' : 'taken';
  return effects.map((effect) => describeEffect(effect, done)).join(', ');
}

function formatPoints(points?: number): string {
  return points === undefined ? '' : formatWhole(points);
}

function describeEffect(effect: DefenseEffect, done: string): string {
  const { kind, percent, points, schools, isRanged, isPerStack } = effect;
  const number = percent === undefined ? formatPoints(points) : `${percent.toString()}%`;
  const amount = number ? `${number} ` : '';
  const range = isRanged ? 'ranged ' : '';
  const damage = `${range}${schools === undefined ? '' : `${nameSchools(schools)} `}damage`;
  const school = nameSchools(schools ?? MAGIC);
  const text = TEXTS[kind]({ amount, damage, school, done });
  return isPerStack ? `${text} per stack` : text;
}
