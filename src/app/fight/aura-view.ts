import type { AuraType } from '../combat-log/log-event';
import type { Grouping } from './group-hits';
import { ENEMIES, RAID, type Side } from './side';

export interface AuraSide extends Side {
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
  side: AuraSide;
}

const ON_RAID: AuraSide = { ...RAID, groupings: ['player', 'ability', 'source'] };

const ON_ENEMIES: AuraSide = { ...ENEMIES, groupings: ['player', 'ability', 'target'] };

export const SIDES: readonly AuraSide[] = [ON_RAID, ON_ENEMIES];

export const BUFFS: AuraView = {
  id: 'buffs',
  name: 'Buffs',
  one: 'Buff',
  type: 'BUFF',
  side: ON_RAID,
};

export const DEBUFFS: AuraView = {
  id: 'debuffs',
  name: 'Debuffs',
  one: 'Debuff',
  type: 'DEBUFF',
  side: ON_ENEMIES,
};

/** In the order in which the page of a try links to them. */
export const AURA_VIEWS: readonly AuraView[] = [BUFFS, DEBUFFS];
