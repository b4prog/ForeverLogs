/** Whose auras or casts a view shows. */
export interface Side {
  /** What the address of the page has. */
  id: string;
  name: string;
  /** As the start of a sentence such as `The enemies had no buffs`. */
  everyone: string;
  isEnemy: boolean;
}

export const RAID: Side = {
  id: 'raid',
  name: 'The raid',
  everyone: 'The raid',
  isEnemy: false,
};

export const ENEMIES: Side = {
  id: 'enemies',
  name: 'Enemies',
  everyone: 'The enemies',
  isEnemy: true,
};
