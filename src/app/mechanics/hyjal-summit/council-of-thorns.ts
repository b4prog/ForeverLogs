import type { KnownBoss } from '../mechanic';

export const COUNCIL_OF_THORNS: KnownBoss = {
  name: 'Council of Thorns',
  isFromGuides: true,
  mechanics: [
    // Those of Mave Whisperwind. It heals all four, unless somebody interrupts it.
    { name: 'Tranquility', signal: { kind: 'cast', spells: [1280634] } },
    // On the others within 20 yards.
    { name: 'Lunar Guidance', signal: { kind: 'aura', on: 'enemy', spells: [1289135] } },
    // Those of Baelin Ashleaf. On the tank.
    {
      name: 'Rip',
      signal: { kind: 'aura', on: 'player', spells: [1289141] },
      hits: [1289141],
    },
    // Until a hunter removes it.
    { name: "Tiger's Fury", signal: { kind: 'aura', on: 'enemy', spells: [1289238] } },
    // On all four until the end of the fight, except for those who do not see him.
    { name: 'Empowering Roar', signal: { kind: 'cast', spells: [1289145] } },
    // After his time as a bear. For 10 seconds, he does nothing and everything hurts him more.
    { name: 'Stun', signal: { kind: 'aura', on: 'enemy', spells: [1289143] } },
    // On the others within 20 yards.
    { name: 'Savage Guidance', signal: { kind: 'aura', on: 'enemy', spells: [1289139] } },
    // Those of Lady Starsong. On the tank. A pool appears where it ends.
    {
      name: 'Moonfire',
      signal: { kind: 'aura', on: 'player', spells: [1280468] },
      hits: [1280468],
    },
    // On whoever stands in the pool of a Moonfire.
    { name: 'Arcane Weakness', signal: { kind: 'aura', on: 'player', spells: [1335345] } },
    // On five random players, until somebody dispels it.
    {
      name: 'Mass Insect Swarm',
      signal: { kind: 'aura', on: 'player', spells: [1289133] },
      hits: [1289133],
    },
    // On the tank.
    { name: 'Starsurge', signal: { kind: 'cast', spells: [1280472] }, hits: [1280472] },
    // Those of Elder Sendariel. It brings treants.
    { name: 'Force of Nature', signal: { kind: 'cast', spells: [1281765] } },
    // On the ground, where a random player stood.
    {
      name: 'Hurricane',
      signal: { kind: 'cast', spells: [1289129], lasts: 30_000 },
      hits: [1289130],
      avoidableBy: 'all',
    },
    // On one of the four or on a treant, which hardly anything hurts for 30 seconds.
    { name: 'Barkskin', signal: { kind: 'aura', on: 'enemy', spells: [1289128] } },
  ],
};
