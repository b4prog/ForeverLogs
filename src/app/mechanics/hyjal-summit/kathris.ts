import type { KnownBoss } from '../mechanic';

export const KATHRIS: KnownBoss = {
  name: 'Kathris the Haunted',
  mechanics: [
    { name: 'Shadow Vent', hits: [1289433], avoidableBy: 'all' },
    // Right next to her.
    { name: 'Aura of Fear', hits: [1294620], avoidableBy: 'all' },
  ],
};
