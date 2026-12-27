import type { KnownBoss } from '../mechanic';

export const TIME_LOST_BATTALION: KnownBoss = {
  name: 'Time-Lost Battalion',
  mechanics: [
    { name: 'Boulder Toss', hits: [1291088], avoidableBy: 'all' },
    { name: 'Fel Fire', hits: [1313148], avoidableBy: 'all' },
  ],
};
