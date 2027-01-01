import type { KnownBoss } from '../mechanic';

/** The game has this name for Ravus and Darlissa. */
export const TORMENT_OF_THE_SAYAAD: KnownBoss = {
  name: 'Torment of the Sayaad',
  mechanics: [
    // On a random player for each of the two. It explodes after 6 seconds, and leaves a Wicked Discharge there.
    {
      name: 'Out With a Bang',
      signal: { kind: 'aura', on: 'player', spells: [1292397, 1292407] },
      hits: [1292406],
    },
    // Where an Out With a Bang ended.
    {
      name: 'Wicked Discharge',
      signal: { kind: 'pool', leftBy: 'aura', spells: [1292397, 1292407], delay: 1500 },
      hits: [1292412],
      avoidableBy: 'all',
      areas: [{ kind: 'circle', radius: 10 }],
    },
    {
      name: 'Passion Nova',
      signal: { kind: 'cast', spells: [1293180] },
      hits: [1293180],
      areas: [{ kind: 'circle', radius: 29.5 }],
    },
    // The player who carries it walks to Ravus or to Darlissa, and dies there.
    {
      name: 'Primal Attraction',
      signal: { kind: 'aura', on: 'player', spells: [1292375, 1292376] },
      hasLink: true,
    },
    // If they are too close to each other, or if a player reached them.
    { name: 'Love Crazed', signal: { kind: 'aura', on: 'enemy', spells: [1309016] } },
    // On the tanks.
    {
      name: 'Ravish',
      signal: { kind: 'cast', spells: [1292465] },
      hits: [1292465],
      tankBusters: [1292465],
    },
  ],
};
