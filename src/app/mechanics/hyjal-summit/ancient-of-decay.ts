import type { KnownBoss } from '../mechanic';

export const ANCIENT_OF_DECAY: KnownBoss = {
  name: 'Ancient of Decay',
  mechanics: [
    { name: 'Spore Explosion', hits: [1315458], avoidableBy: 'all' },
    { name: 'Rotting Breath', hits: [1258572], avoidableBy: 'others' },
  ],
};
