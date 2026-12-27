import type { KnownBoss } from '../mechanic';

export const RESTORATION_OF_ALARO: KnownBoss = {
  name: "The Restoration of Ala'ro",
  mechanics: [
    { name: 'Lunar Rage', hits: [1306794, 1306811], avoidableBy: 'all' },
    { name: 'Lucent Beam', hits: [1300821], avoidableBy: 'all' },
    { name: 'Cyclonic Winds', hits: [1289941], avoidableBy: 'all' },
  ],
  // The raid has to run from the enraged Druids of the Claw, which kill almost anybody at once.
  avoidableCreatures: ['270765', '264135', '256478'],
};
