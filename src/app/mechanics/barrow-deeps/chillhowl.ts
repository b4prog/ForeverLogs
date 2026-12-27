import type { KnownBoss } from '../mechanic';

export const CHILLHOWL: KnownBoss = {
  name: 'Chillhowl',
  mechanics: [
    { name: 'Snowlder Toss', hits: [1302846], avoidableBy: 'all' },
    { name: 'Furious Smash', hits: [1304936], avoidableBy: 'all' },
    // What Furious Smash leaves on the ground.
    { name: 'Snowdrift', hits: [1305338], avoidableBy: 'all' },
  ],
};
