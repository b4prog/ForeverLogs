import type { KnownBoss } from '../mechanic';

export const WILD_KING: KnownBoss = {
  name: 'The Wild King',
  mechanics: [
    { name: 'Detonate', hits: [1269508], avoidableBy: 'all' },
    { name: 'Savage Slam', hits: [1269877], avoidableBy: 'all' },
    { name: 'Assimilation', hits: [1269532, 1269048], avoidableBy: 'all' },
  ],
};
