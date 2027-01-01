/** A spell of a class, such as Frostbolt. */
export interface Ability {
  /** In English. Visitors see the name that the log has instead, which is in the language of the game. */
  name: string;
  /** The ID of each rank, from the lowest to the highest. Players also use lower ranks than the highest one. */
  ids: readonly number[];
  /** Whether the game calls some of these spells something else, such as others that share the cooldown. */
  hasOtherNames?: true;
}

/** How long something takes, such as a cooldown. */
export interface Duration {
  /** Without any talent. */
  seconds: number;
  /** The talents that change it. */
  talents?: readonly {
    node: number;
    /** By how much it changes with one point, with two points and so on. */
    seconds: readonly number[];
  }[];
}

/**
 * From where on a result is good, and from where on it is fair. Both are parts of a whole, from 0 to 1. Less is
 * better if `good` is the lower one.
 */
export interface Goal {
  good: number;
  fair: number;
}

interface AnyCheck {
  /** Tells the player how to do it better, or why it matters. */
  advice: string;
  /** Replaces the usual goal of this kind of check. */
  goal?: Goal;
  /** Whether it depends on the fight, or on what the raid agreed. Then the site shows the result, but does not rate it. */
  isInfo?: true;
  /** The node of a talent. Only players who have it get this check. */
  needs?: number;
  /** The node of a talent. Players who have it do not get this check. */
  excludedBy?: number;
  /**
   * Whether it needs an enemy next to the player, such as an attack with a melee weapon. Only for a specialization that
   * also fights from a distance.
   */
  isMelee?: true;
}

/** How much of the time something was there, such as a curse on the boss. */
export interface UptimeCheck extends AnyCheck {
  kind: 'uptime';
  aura: Ability;
  /** Who should have it. For the raid, it is enough if one of them does. */
  on: 'player' | 'enemy' | 'raid';
  /** It only counts with this many stacks or more. */
  stacks?: number;
  /** Whether it also counts from other players. Then only those who cast it get this check. */
  isShared?: true;
  /**
   * Whether players also do well without it, or the log can miss it because it is so old. Then only players who had it
   * get this check.
   */
  isOptional?: true;
}

/** How often the player used something that has a cooldown. */
export interface UseCheck extends AnyCheck {
  kind: 'use';
  /** Has the ranks of several spells if they share a cooldown. */
  ability: Ability;
  /** From one use to the next one, so with the time that the cast takes. */
  cooldown: Duration;
  /** It only works on an enemy with less health than this, from 0 to 1. */
  below?: number;
  /** Whether it only matters while enemies attack the player. */
  whileAttacked?: true;
}

/** How often the player used a buff that makes another cast better, before it was lost. */
export interface ProcCheck extends AnyCheck {
  kind: 'proc';
  aura: Ability;
  usedBy: Ability;
  /** Whether the player keeps the buff after such a cast, until its time is over. Then nothing gets lost if it is renewed. */
  isKept?: true;
}

/** What has to be there for a good cast. */
export type Condition = BuffCondition | TargetCondition | ComboPointsCondition;

/** The player has a buff. */
export interface BuffCondition {
  kind: 'buff';
  aura: Ability;
  /** At least this many. */
  stacks?: number;
}

/** The target has something that the player cast on it before. */
export interface TargetCondition {
  kind: 'target';
  aura: Ability;
  /** At least this many. */
  stacks?: number;
}

export interface ComboPointsCondition {
  kind: 'comboPoints';
  /** At least this many. */
  points: number;
}

/** How often the player cast something at the right moment. */
export interface TimingCheck extends AnyCheck {
  kind: 'timing';
  ability: Ability;
  /** One of these is enough. */
  when: readonly Condition[];
}

/** How often the player cast something again too early, which cuts off what was left of it. */
export interface RenewalCheck extends AnyCheck {
  kind: 'renewal';
  aura: Ability;
  duration: Duration;
  /** In seconds. This much can be left without any harm. */
  rest: number;
}

/** How much of a resource the player lost because the bar was full, or by a change of the stance or the form. */
export interface LossCheck extends AnyCheck {
  kind: 'loss';
  resource: 'mana' | 'rage' | 'energy';
  /** What the player has one of at a time, if leaving it costs some of the resource. */
  change?: { of: 'stance' | 'form'; auras: Ability };
}

/** How many combo points came on top of the five that a target can have. */
export interface ComboPointsCheck extends AnyCheck {
  kind: 'comboPoints';
}

/** How much of the time the player cast something. */
export interface CastingCheck extends AnyCheck {
  kind: 'casting';
}

/** How many casts the player began but did not finish. */
export interface StoppedCastsCheck extends AnyCheck {
  kind: 'stoppedCasts';
}

/** How much of the time the player hit an enemy with a weapon. */
export interface AttackingCheck extends AnyCheck {
  kind: 'attacking';
  /** With Auto Shot, or with the swings of a melee weapon. */
  isShooting?: true;
}

/** How much of the time a pet attacked. */
export interface PetCheck extends AnyCheck {
  kind: 'pet';
}

/** How much of the healing nobody needed. */
export interface OverhealingCheck extends AnyCheck {
  kind: 'overhealing';
}

/** How much mana the player had left at the end. */
export interface ManaCheck extends AnyCheck {
  kind: 'mana';
}

/** How much of the fight the player was dead, before the raid fell apart. */
export interface DeadCheck extends AnyCheck {
  kind: 'dead';
}

/** What hit the player that good players avoid. */
export interface AvoidableCheck extends AnyCheck {
  kind: 'avoidable';
}

/** Whether the player ate before the pull. */
export interface FoodCheck extends AnyCheck {
  kind: 'food';
}

/** Whether the player had a flask. */
export interface FlaskCheck extends AnyCheck {
  kind: 'flask';
}

/** Which elixirs the player had. Several work at once, and which ones help depends on the buffs of the raid. */
export interface ElixirsCheck extends AnyCheck {
  kind: 'elixirs';
}

/** Which potions the player drank. */
export interface PotionsCheck extends AnyCheck {
  kind: 'potions';
}

/** How many of the worn items are enchanted, among those where an enchantment helps the player. */
export interface EnchantsCheck extends AnyCheck {
  kind: 'enchants';
}

interface Checks {
  uptime: UptimeCheck;
  use: UseCheck;
  proc: ProcCheck;
  timing: TimingCheck;
  renewal: RenewalCheck;
  loss: LossCheck;
  comboPoints: ComboPointsCheck;
  casting: CastingCheck;
  stoppedCasts: StoppedCastsCheck;
  attacking: AttackingCheck;
  pet: PetCheck;
  overhealing: OverhealingCheck;
  mana: ManaCheck;
  dead: DeadCheck;
  avoidable: AvoidableCheck;
  food: FoodCheck;
  flask: FlaskCheck;
  elixirs: ElixirsCheck;
  potions: PotionsCheck;
  enchants: EnchantsCheck;
}

export type CheckKind = keyof Checks;

/** Something that the site looks at to tell how well a player did. All its texts are the site's own words. */
export type Check<Kind extends CheckKind = CheckKind> = Checks[Kind];
