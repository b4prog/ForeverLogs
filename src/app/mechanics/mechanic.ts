/** Something that a boss or its helpers do. */
export interface Mechanic {
  /** In English. Visitors see the name that the log has. */
  name: string;
  /** The spells whose damage belongs to it, by the ID that the damage has. The cast often has another one. */
  hits: readonly number[];
  /**
   * Who takes none of these hits by standing and moving well: everybody, or everybody but the player whom the
   * enemy attacks, as with a breath.
   *
   * Missing if nobody can avoid them, or if that also depends on others: what jumps to neighbors, and what
   * somebody has to dispel or interrupt.
   */
  avoidableBy?: 'all' | 'others';
}

/** What the site knows about a boss. */
export interface KnownBoss {
  /** In English. Visitors see the name that the log has. */
  name: string;
  mechanics: readonly Mechanic[];
  /** The creatures that nobody has to be hit by in melee, by their ID. */
  avoidableCreatures?: readonly string[];
}
