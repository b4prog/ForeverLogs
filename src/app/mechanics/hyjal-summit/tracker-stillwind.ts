import type { KnownBoss } from '../mechanic';

export const TRACKER_STILLWIND: KnownBoss = {
  name: 'Tracker Stillwind',
  mechanics: [
    { name: 'Multi-Shot', hits: [1289053], avoidableBy: 'all' },
    { name: 'Freezing Trap', hits: [1294353], avoidableBy: 'all' },
    { name: 'Burning Blade', hits: [1294269], avoidableBy: 'others' },
  ],
};
