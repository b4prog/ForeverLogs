import type { KnownBoss } from '../mechanic';

export const GHARALIS: KnownBoss = {
  name: 'Gharalis the Abyssal',
  mechanics: [
    // Where it lands, and the pool that it leaves.
    {
      name: 'Rotting Spit',
      signal: { kind: 'cast', spells: [1263726] },
      hits: [1263733, 1263738],
      avoidableBy: 'all',
    },
    // Until the player who carries it goes into the water.
    {
      name: 'Reeking Miasma',
      signal: { kind: 'aura', on: 'player', spells: [1298627] },
      hits: [1298630],
      areas: [{ kind: 'circle', radius: 10.5 }],
    },
    // It hurts the whole raid, then for another 30 seconds.
    { name: 'Boiling Scream', signal: { kind: 'cast', spells: [1263086] }, hits: [1263086] },
    // On the tank.
    {
      name: 'Vicious Bite',
      signal: { kind: 'aura', on: 'player', spells: [1263129] },
      hits: [1263129],
    },
    // He gets it with a new life if Kathris is back in his body before the raid defeats her.
    { name: 'Unstable Possession', signal: { kind: 'aura', on: 'enemy', spells: [1287664] } },
    { name: 'Piercing Wail', signal: { kind: 'cast', spells: [1287735] } },
  ],
  phases: [
    { name: 'Gharalis' },
    { name: 'Kathris', start: { kind: 'joins', creature: '254472' } },
    { name: 'Gharalis', start: { kind: 'auraStart', spell: 1287664 } },
  ],
};
