import type { KnownBoss } from '../mechanic';

export const KHALITH: KnownBoss = {
  name: 'Khalith the Dreadspinner',
  mechanics: [
    // She runs after the player who carries it.
    {
      name: 'Fixate',
      signal: { kind: 'aura', on: 'player', spells: [1308207] },
      hasLink: true,
    },
    // On a player whom she reached. The log does not have what this does to them: they die unless the raid soon
    // destroys the web.
    {
      name: 'Coiled Gallows',
      signal: { kind: 'cast', on: 'player', spells: [1308194], lasts: 10_000 },
    },
    // Of Arrax, on the tank.
    {
      name: 'Dreadful Pierce',
      signal: { kind: 'cast', spells: [1292327] },
      hits: [1292327],
      tankBusters: [1292327],
    },
    // Of Arrax, on the whole raid. Somebody has to dispel it.
    {
      name: 'Ruinous Blight',
      signal: { kind: 'aura', on: 'player', spells: [1292328] },
      hits: [1292328],
    },
    // Of Khalith after the death of Arrax.
    { name: 'Enrage', signal: { kind: 'aura', on: 'enemy', spells: [1311115] } },
    // Of Arrax after the death of Khalith.
    { name: 'Berserk', signal: { kind: 'aura', on: 'enemy', spells: [26662] } },
  ],
};
