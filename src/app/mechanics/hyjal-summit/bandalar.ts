import type { KnownBoss } from '../mechanic';

export const BANDALAR: KnownBoss = {
  name: 'Bandalar',
  isFromGuides: true,
  mechanics: [
    {
      name: 'Wild Slash',
      signal: { kind: 'cast', spells: [1250494] },
      hits: [1250494],
      avoidableBy: 'others',
    },
    // It brings seven treants.
    { name: 'Force of Nature', signal: { kind: 'cast', spells: [1250316] } },
    // On five random players, until somebody dispels it.
    {
      name: 'Entangling Roots',
      signal: { kind: 'aura', on: 'player', spells: [1250381] },
      hits: [1250381],
    },
    // On three random players, right after the roots. When it ends, it also hits whoever is near them.
    {
      name: "Heaven's Wrath",
      signal: { kind: 'aura', on: 'player', spells: [1250387] },
      hits: [1250396],
    },
  ],
};
