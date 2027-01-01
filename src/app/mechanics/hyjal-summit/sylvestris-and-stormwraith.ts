import type { KnownBoss } from '../mechanic';

export const SYLVESTRIS_AND_STORMWRAITH: KnownBoss = {
  name: 'Sylvestris and Stormwraith',
  mechanics: [
    { name: 'Rain of Arrows', hits: [1272606], avoidableBy: 'all' },
    // It jumps from player to player.
    { name: 'Ricochet', signal: { kind: 'cast', spells: [1272758] }, hits: [1272758] },
    // On the tank.
    {
      name: 'Charged Shot',
      signal: { kind: 'cast', spells: [1272771] },
      hits: [1272771],
      tankBusters: [1272771],
    },
    // On the tank. The attack also hits up to two others who stand close.
    {
      name: 'Rupture',
      signal: { kind: 'aura', on: 'player', spells: [1272982] },
      hits: [1272982],
    },
    // On a random player and whoever is near them.
    {
      name: 'Storm Leap',
      signal: { kind: 'cast', spells: [1272962] },
      hits: [1272962],
      areas: [{ kind: 'circle', radius: 10 }],
    },
    // It hurts the player who still carries it after 15 seconds.
    {
      name: 'Ruination',
      signal: { kind: 'aura', on: 'player', spells: [1272973] },
      hits: [1272973],
    },
    {
      name: 'Lightning Aura',
      signal: { kind: 'aura', on: 'enemy', spells: [1307007] },
      hits: [1307008],
      areas: [{ kind: 'circle', radius: 10 }],
    },
  ],
  phases: [
    { name: 'Sylvestris' },
    // As long as Sylvestris has Elune's Grace.
    { name: 'Stormwraith', start: { kind: 'auraStart', spell: 1272794 } },
    { name: 'Both', start: { kind: 'auraEnd', spell: 1272794 } },
  ],
};
