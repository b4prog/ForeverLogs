import type { PlayerClass } from '../combat-log/fight';
import type { Ability, Check } from './check';

export type Role = 'tank' | 'healer' | 'damage';

/** What the site knows about players of a class who have most of their points in the same talent tree. */
export interface Spec {
  playerClass: PlayerClass;
  /** The talent tree, such as `Feral`. */
  tree: string;
  role: Role;
  /** Whether they have to stand next to an enemy to hurt it. */
  isMelee: boolean;
  /**
   * The buff of the form that only this role of the tree fights in. The time without it does not count, because the
   * player had another role then.
   */
  form?: Ability;
  /** The most important one comes first. */
  checks: readonly Check[];
  /** Whether no log has confirmed the checks yet. Their numbers then only come from guides and from the game. */
  isFromGuides?: true;
}
