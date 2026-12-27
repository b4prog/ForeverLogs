import type { KnownBoss } from '../mechanic';

export const UMBRINOTH: KnownBoss = {
  name: 'Umbrinoth',
  // Legion Flame is missing, because the ID of its damage is not known yet.
  mechanics: [
    // Around an Infernal.
    { name: 'Hellfire', hits: [1295875], avoidableBy: 'all' },
    // Around an imp.
    { name: 'Phase Explosion', hits: [1296425], avoidableBy: 'all' },
  ],
};
