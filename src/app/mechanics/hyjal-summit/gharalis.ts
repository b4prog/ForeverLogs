import type { KnownBoss } from '../mechanic';

export const GHARALIS: KnownBoss = {
  name: 'Gharalis the Abyssal',
  mechanics: [
    // Where it lands, and the pool that it leaves.
    { name: 'Rotting Spit', hits: [1263733, 1263738], avoidableBy: 'all' },
  ],
};
