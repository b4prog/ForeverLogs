import type { KnownBoss } from '../mechanic';

export const AMETHRAX: KnownBoss = {
  name: 'Amethrax',
  mechanics: [
    // On the whole raid, for 5 seconds.
    { name: 'Geode Pulse', signal: { kind: 'cast', spells: [1305867] }, hits: [1305867] },
    // It pulls the crystals of the room together. That leaves a large Unstable Amethyst.
    { name: 'Amethyst Attunement', signal: { kind: 'cast', spells: [1304518] } },
    {
      name: 'Crystal Breaker',
      signal: { kind: 'cast', spells: [1322304] },
      hits: [1322304],
      tankBusters: [1322304],
      avoidableBy: 'others',
      areas: [{ kind: 'cone', angle: 30, reach: 43 }],
    },
    // It throws crystals all over the room, and leaves an Unstable Amethyst too.
    { name: 'Amethyst Expulsion', signal: { kind: 'cast', spells: [1305127] } },
    { name: 'Unstable Amethyst', hits: [1306262], avoidableBy: 'all' },
  ],
  phases: [
    { name: 'Geode Pulse' },
    { name: 'Crystal Breaker', start: { kind: 'cast', spell: 1304518 } },
    { name: 'Geode Pulse', start: { kind: 'cast', spell: 1305127 } },
  ],
};
