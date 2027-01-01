import type { KnownBoss } from '../mechanic';

export const KATHRIS: KnownBoss = {
  name: 'Kathris the Haunted',
  mechanics: [
    // During the Soul Tether. Once it ends, a ghost and a Shadow Vent appear there.
    {
      name: 'Soul Rip',
      signal: { kind: 'aura', on: 'player', spells: [1269555, 1286298, 1286299] },
      hits: [1269557],
      areas: [{ kind: 'circle', radius: 7.5, isOnlyAtEnd: true }],
    },
    // The spell is that of the invisible creature in its middle, which appears there.
    {
      name: 'Shadow Vent',
      signal: { kind: 'pool', leftBy: 'cast', spells: [26586], delay: 4000 },
      hits: [1289433],
      avoidableBy: 'all',
      areas: [{ kind: 'circle', radius: 8 }],
    },
    // Right next to her.
    { name: 'Aura of Fear', hits: [1294620], avoidableBy: 'all' },
    { name: 'Soul Tether', signal: { kind: 'aura', on: 'enemy', spells: [1270498] } },
    // Of a ghost that reached her.
    { name: 'Malady', signal: { kind: 'cast', spells: [1270427] }, hits: [1270427] },
    { name: 'Haunt', signal: { kind: 'aura', on: 'enemy', spells: [1269872] }, hits: [1269554] },
    // Until somebody interrupts it.
    { name: 'Shriek', signal: { kind: 'cast', spells: [1269546] }, hits: [1269546] },
    // Whoever still carries it after 12 seconds fights for her.
    {
      name: 'Tortured Mind',
      signal: { kind: 'aura', on: 'player', spells: [1289435] },
      hits: [1289435],
    },
    { name: 'Cause Insanity', signal: { kind: 'aura', on: 'player', spells: [1289434] } },
    // On the tank. It also hits two others who stand close.
    {
      name: 'Shrouding Bolt',
      signal: { kind: 'aura', on: 'player', spells: [1269404] },
      hits: [1269404],
      tankBusters: [1269404],
    },
  ],
  phases: [
    { name: 'Kathris' },
    { name: 'Soul Tether', start: { kind: 'auraStart', spell: 1270498 } },
    { name: 'Kathris', start: { kind: 'auraEnd', spell: 1270498 } },
  ],
};
