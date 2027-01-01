import type { PlayerClass } from '../combat-log/fight';

/**
 * Where an effect comes from. What a pet does belongs to the class of its owner, and `enemy` is what a boss does to the
 * raid or to itself.
 */
export type Origin = PlayerClass | 'race' | 'item' | 'set' | 'enchantment' | 'consumable' | 'enemy';

/**
 * Who has the effect: the user alone, one player of the choice of the user, everybody near the user, the enemy that
 * attacks, or the player whom an enemy hit. This does not tell who cast it. A shield of scope `ally` can be from the
 * player or from somebody else, which only the log knows.
 */
export type Scope = 'self' | 'ally' | 'group' | 'attacker' | 'victim';

/**
 * How it starts:
 *
 * - `cooldown`: for the moments when it is needed most, because it takes long until the next time.
 * - `rotation`: again and again during a fight.
 * - `use`: with an item or a consumable.
 * - `proc`: on its own, when something else happens.
 * - `standing`: once for a long time, such as a stance, an aura or an elixir.
 * - `upkeep`: on an enemy, which has it for most of the fight.
 * - `passive`: on its own and always. The log has nothing about it, or it only tells what is not possible for now.
 */
export type Activation =
  'cooldown' | 'rotation' | 'use' | 'proc' | 'standing' | 'upkeep' | 'passive';

/** What makes a hit smaller, or less likely. On an enemy, it is about the hits of that enemy. */
export type ProtectionKind =
  | 'lessDamage'
  | 'absorb'
  | 'immunity'
  | 'armor'
  | 'block'
  | 'blockValue'
  | 'spellBlock'
  | 'dodge'
  | 'parry'
  | 'defense'
  | 'misses'
  | 'resistance'
  | 'reflect'
  | 'transfer'
  | 'maxHealth'
  | 'attackPower'
  | 'disarm';

/**
 * What helps to survive, but not against a hit: less hits, health after a hit, a second life, to get free from a stun
 * or a fear, or to have no enemy left.
 */
export type HelpKind =
  'attackSpeed' | 'heal' | 'regeneration' | 'moreHealing' | 'secondLife' | 'freedom' | 'escape';

/** What makes it harder to survive. A `lockout` keeps a player from getting something again. */
export type RiskKind =
  | 'moreDamage'
  | 'fasterAttacks'
  | 'lessArmor'
  | 'lessResistance'
  | 'lessHealing'
  | 'healthCost'
  | 'lockout';

export type EffectKind = ProtectionKind | HelpKind | RiskKind;

/** A part of what a defense does. The numbers are those of its highest rank, without talents. */
export interface DefenseEffect {
  kind: EffectKind;
  /** Missing if the data of the game does not tell, such as for a talent with several ranks. */
  percent?: number;
  /** Health, damage, armor or whatever else the kind is about. Missing as `percent`. */
  points?: number;
  /** Against which schools of damage, as the bits of `Spell.school`. Missing if the school does not matter. */
  schools?: number;
  /** Only against bows, guns and the like. */
  isRanged?: true;
  /** Only against these spells. */
  spells?: readonly number[];
  /** Whether the numbers are those of a single stack. */
  isPerStack?: true;
}

/**
 * Something that protects players, that helps them to survive, or that puts them at risk. Everything here comes from
 * the data of the game, and not from a log: see `docs/defenses-research.md`.
 */
export interface Defense {
  /** It never changes, even if the name or an ID does. */
  key: string;
  /** In English. The log has the name of the spell in the language of the game. */
  name: string;
  /** What the game calls its spells, if that is not `name`. */
  spellNames?: readonly string[];
  origin: Origin;
  scope: Scope;
  activation: Activation;
  /** The first one is what it is for. */
  effects: readonly DefenseEffect[];
  /** What the log has when somebody uses it. This alone never proves that it protected anybody. */
  casts?: readonly number[];
  /** What the unit has for as long as the effect lasts. */
  auras?: readonly number[];
  /** What the log has for its heals, also for those of an aura. */
  heals?: readonly number[];
  /** What starts it: a talent, the bonus of an item or a buff that waits for something. */
  triggers?: readonly number[];
  items?: readonly number[];
  /** The IDs of the item sets that give it. */
  sets?: readonly number[];
  enchantments?: readonly number[];
  /** How long it lasts. Missing if it has no end, and if it does not last at all. */
  seconds?: number;
  /** In seconds. For a `proc`, this is how long it takes at least until the next one. */
  cooldown?: number;
  /** How many attacks or uses end it, even before its time is over. */
  charges?: number;
  /** The node of the talent that it needs: see `Talent`. Without this talent, it does not protect. */
  talent?: number;
  /** Whether the log never has its aura. So it only tells when somebody used it. */
  isHidden?: true;
  /** Whether the player keeps it in death. */
  isDeathproof?: true;
  /** Whether a log of the game has it. Without this, only the data of the game does. */
  isInLogs?: true;
  /** What is not clear about it, in English. */
  doubt?: string;
}
