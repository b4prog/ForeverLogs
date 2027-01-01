import type { KnownBoss } from '../mechanic';

export const ANCIENT_OF_DECAY: KnownBoss = {
  name: 'Ancient of Decay',
  mechanics: [
    // It hurts the player who carries it until the raid dispels it. Then mushrooms grow there, which give it to
    // whoever stands in them.
    {
      name: 'Mycosis',
      signal: { kind: 'aura', on: 'player', spells: [1258971] },
      hits: [1258971],
    },
    // As long as he channels it, other mushrooms appear below the players.
    { name: 'Putrefaction', signal: { kind: 'aura', on: 'enemy', spells: [1258974] } },
    // Those of the Putrefaction, 5 seconds after they appeared.
    {
      name: 'Spore Explosion',
      signal: { kind: 'cast', spells: [1315458] },
      hits: [1315458],
      avoidableBy: 'all',
      areas: [{ kind: 'circle', radius: 5 }],
    },
    {
      name: 'Rotting Breath',
      signal: { kind: 'cast', spells: [1258572] },
      hits: [1258572],
      tankBusters: [1258572],
      avoidableBy: 'others',
    },
    // On the tank.
    {
      name: 'Putrid Strike',
      signal: { kind: 'cast', spells: [1258277] },
      hits: [1258277],
      tankBusters: [1258277],
    },
  ],
  phases: [
    { name: 'Mycosis' },
    { name: 'Putrefaction', start: { kind: 'auraStart', spell: 1258974 } },
    { name: 'Mycosis', start: { kind: 'auraEnd', spell: 1258974 } },
  ],
};
