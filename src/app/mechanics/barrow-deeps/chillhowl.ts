import type { KnownBoss } from '../mechanic';

export const CHILLHOWL: KnownBoss = {
  name: 'Chillhowl',
  mechanics: [
    // On the tank. Each one adds a stack of Bitter Cold, which makes the next ones hurt more.
    {
      name: 'Rime Slam',
      signal: { kind: 'cast', spells: [1302623] },
      hits: [1302623],
      tankBusters: [1302623],
    },
    { name: 'Bitter Cold', signal: { kind: 'aura', on: 'player', spells: [1302609] } },
    // On two random players, and on whoever is near them.
    {
      name: 'Stalagmite Upheaval',
      signal: { kind: 'cast', spells: [1302987] },
      hits: [1302989, 1305105],
    },
    // It lands 2 seconds after the cast, where a random player stood.
    {
      name: 'Snowlder Toss',
      signal: { kind: 'cast', spells: [1302770] },
      hits: [1302846],
      avoidableBy: 'all',
    },
    // It pulls everybody to him for 10 seconds. The log calls its damage Blizzard.
    {
      name: 'Frigid Squall',
      signal: { kind: 'aura', on: 'enemy', spells: [1302882] },
      hits: [1311628],
    },
    // Right after the Frigid Squall, around him.
    {
      name: 'Furious Smash',
      signal: { kind: 'cast', spells: [1304936] },
      hits: [1304936],
      avoidableBy: 'all',
    },
    // What Furious Smash leaves on the ground.
    { name: 'Snowdrift', hits: [1305338], avoidableBy: 'all' },
  ],
  phases: [
    { name: 'Chillhowl' },
    { name: 'Frigid Squall', start: { kind: 'auraStart', spell: 1302882 } },
    { name: 'Chillhowl', start: { kind: 'auraEnd', spell: 1302882 } },
  ],
};
