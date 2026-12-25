import type { AuraType } from '../combat-log/log-event';
import type { Grouping } from './group-hits';

/** Whose auras a table shows. */
export interface Side {
  /** What the address of the page has. */
  id: string;
  name: string;
  /** Who had none, for a sentence such as `The raid had no debuffs`. */
  everyone: string;
  isEnemy: boolean;
  /**
   * What the visitor can group the auras by, and choose one of. The player had the aura, and the source
   * cast it. But if an enemy is the target, the player is who cast it.
   */
  groupings: readonly Grouping[];
}

/** A view of the buffs or of the debuffs of a fight. */
export interface AuraView {
  /** What the address of the page has. */
  id: string;
  name: string;
  /** The name of a single one. */
  one: string;
  type: AuraType;
  /** Whose auras it shows until the visitor chooses the other side. */
  side: Side;
}

const RAID: Side = {
  id: 'raid',
  name: 'The raid',
  everyone: 'The raid',
  isEnemy: false,
  groupings: ['player', 'ability', 'source'],
};

const ENEMIES: Side = {
  id: 'enemies',
  name: 'Enemies',
  everyone: 'The enemies',
  isEnemy: true,
  groupings: ['player', 'ability', 'target'],
};

export const SIDES: readonly Side[] = [RAID, ENEMIES];

export const BUFFS: AuraView = {
  id: 'buffs',
  name: 'Buffs',
  one: 'Buff',
  type: 'BUFF',
  side: RAID,
};

export const DEBUFFS: AuraView = {
  id: 'debuffs',
  name: 'Debuffs',
  one: 'Debuff',
  type: 'DEBUFF',
  side: ENEMIES,
};

/** In the order in which the page of a try links to them. */
export const AURA_VIEWS: readonly AuraView[] = [BUFFS, DEBUFFS];
