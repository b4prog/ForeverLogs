import type { KnownBoss } from '../mechanic';

export const SONYA_DARKHALLOW: KnownBoss = {
  name: 'Sonya Darkhallow',
  mechanics: [
    { name: 'Shadow Barrage', hits: [1305053], avoidableBy: 'all' },
    { name: 'Shadow Pool', hits: [1305343], avoidableBy: 'all' },
    { name: 'Mark of the Raven', hits: [1310753], avoidableBy: 'all' },
  ],
};
