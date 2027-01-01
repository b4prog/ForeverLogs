/**
 * How the log tells that a mechanic happens, and for how long. The numbers are the IDs of spells, and any of
 * them is enough.
 */
export type Signal = AuraSignal | GroundSignal | PoolSignal | CastSignal;

/** A debuff that a player carries, or an aura of an enemy that does something as long as it has it. */
export interface AuraSignal {
  kind: 'aura';
  on: 'player' | 'enemy';
  spells: readonly number[];
}

/** Something on the ground. An invisible creature stands there, and has this aura until it is gone. */
export interface GroundSignal {
  kind: 'ground';
  spells: readonly number[];
}

/**
 * Something that another mechanic leaves on the ground until the end of the fight. The log does not have it, but it
 * has what leaves it there: an aura, where its player is when it ends, or a cast, where its enemy is when it is
 * finished.
 */
export interface PoolSignal {
  kind: 'pool';
  leftBy: 'aura' | 'cast';
  /** Those of the aura or of the cast. */
  spells: readonly number[];
  /** In milliseconds. How long it is there before it does anything. */
  delay?: number;
  /** The debuff that it takes away from the first player who comes with it. The pool is gone then. */
  clears?: number;
}

/** An enemy casts it. */
export interface CastSignal {
  kind: 'cast';
  /**
   * Set if this is about the player at whom the enemy casts it, and not about the enemy. That player then carries
   * something that is no aura in the log, such as a web, until it is over or the player dies.
   */
  on?: 'player';
  spells: readonly number[];
  /**
   * In milliseconds. How long it takes to cast, but only if that is more than 10 seconds. Without this, the site takes a
   * cast that is not finished by then for one that the enemy stopped.
   */
  castTime?: number;
  /** In milliseconds. How long it goes on once the cast is finished. */
  lasts?: number;
}

/** What a mechanic covers. */
export type MechanicArea = Circle | Cone;

/** Around the player who carries it, around the enemy that casts it or its target, or on the ground. */
export interface Circle extends MeasuredArea {
  kind: 'circle';
  /** In yards. */
  radius: number;
  /**
   * Set to `caster` if it is around the enemy that gave the aura, and not around the player who carries it. Set to
   * `target` if it is around the player at whom the enemy casts it, and not around the enemy. It then moves with that
   * player until the cast is finished. The game decides right then whom it hits, however long it takes to get there.
   */
  around?: 'caster' | 'target';
  /** Whether it only hurts when the mechanic ends, such as a bomb. */
  isOnlyAtEnd?: boolean;
  /** Whether it helps whoever stands in it, instead of hurting them. */
  isHelpful?: boolean;
}

/** In front of the enemy that casts it, or behind it. */
export interface Cone extends MeasuredArea {
  kind: 'cone';
  /** In degrees. How far it goes to each side from where the enemy looks, or from the other way if it is behind it. */
  angle: number;
  /** In yards. */
  reach: number;
  /** Whether it is behind the enemy, such as the sweep of a tail. */
  isBehind?: boolean;
}

interface MeasuredArea {
  /** Which hits of the mechanic it is about. Missing if it is about all of them. */
  hits?: readonly number[];
}

/** Something that a boss or its helpers do. */
export interface Mechanic {
  /**
   * In English, as the game calls the spell of its signal. Without a signal, and for a pool that hurts, it is the
   * spell of its hits. Visitors see the name that the log has.
   */
  name: string;
  /** Missing if the log only has the hits. */
  signal?: Signal;
  /**
   * The spells whose damage belongs to it, by the ID that the damage has. The cast often has another one.
   * Missing if it does not hurt.
   */
  hits?: readonly number[];
  /**
   * Those of `hits` that an enemy aims at the tank, and that take at least a fifth of the health of most tanks. Only with
   * hits that `make check-logs` confirms.
   */
  tankBusters?: readonly number[];
  /**
   * Who takes none of these hits by standing and moving well: everybody, or everybody but the player whom the
   * enemy attacks, as with a breath.
   *
   * Missing if nobody can avoid them, or if that also depends on others: what jumps to neighbors, and what
   * somebody has to dispel or interrupt.
   */
  avoidableBy?: 'all' | 'others';
  /** Only with a size that `make check-logs` confirms. */
  areas?: readonly MechanicArea[];
  /**
   * Whether the replay links the player who carries the aura with the enemy that gave it, such as one that runs after
   * the player.
   */
  hasLink?: boolean;
}

/** What starts a phase, each time that it happens. A spell and a creature have their ID here. */
export type PhaseStart =
  /** An enemy gets the aura, or starts to cast the spell and finishes that. */
  | { kind: 'auraStart' | 'cast'; spell: number }
  /** No enemy has the aura any longer, or no player if this is about them. */
  | { kind: 'auraEnd'; on?: 'player'; spell: number }
  /** The creature deals or takes damage for the first time, or again after it left the fight for a while. */
  | { kind: 'joins'; creature: string }
  /** The last of these creatures dies. */
  | { kind: 'dead'; creatures: readonly string[] }
  /** The creature has less than this part of its health for the first time. The part is from 0 to 1. */
  | { kind: 'health'; creature: string; below: number };

/** A part of a fight in which a boss does other things than before. It goes on until another one starts. */
export interface Phase {
  /** In English, because the log has no name for it. */
  name: string;
  /** Missing for the phase that starts with the pull. */
  start?: PhaseStart;
}

/** What the site knows about a boss. */
export interface KnownBoss {
  /** In English, as the game calls the encounter. Visitors see the name that the log has. */
  name: string;
  mechanics: readonly Mechanic[];
  /** If something else starts a phase when it comes back, both have the same name. */
  phases?: readonly Phase[];
  /** The creatures that nobody has to be hit by in melee, by their ID. */
  avoidableCreatures?: readonly string[];
  /**
   * Whether the site knows the boss only from guides. It then has neither areas nor phases, because only a log can
   * confirm those, and the journal says that something can be missing.
   */
  isFromGuides?: boolean;
}
