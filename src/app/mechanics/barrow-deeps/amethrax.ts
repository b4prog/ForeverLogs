import type { KnownBoss } from '../mechanic';

export const AMETHRAX: KnownBoss = {
  name: 'Amethrax',
  mechanics: [
    { name: 'Crystal Breaker', hits: [1322304], avoidableBy: 'others' },
    { name: 'Unstable Amethyst', hits: [1306262], avoidableBy: 'all' },
  ],
};
