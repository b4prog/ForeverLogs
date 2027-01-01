import type { KnownBoss } from '../mechanic';

export const PRIESTESS_OF_THE_ECLIPSE: KnownBoss = {
  name: 'Priestess of the Eclipse',
  mechanics: [
    // It hurts the player who carries it until the raid dispels it. Then a Collapsing Star appears there.
    {
      name: 'Lunar Mark',
      signal: { kind: 'aura', on: 'player', spells: [1271351] },
      hits: [1271351],
    },
    {
      name: 'Collapsing Star',
      signal: { kind: 'ground', spells: [1271357] },
      hits: [1271414],
      avoidableBy: 'all',
      areas: [{ kind: 'circle', radius: 9 }],
    },
    // On the tank. Every 4 seconds, it also hits everybody near her, and at its end everybody near the tank.
    {
      name: 'Lunar Fire',
      signal: { kind: 'aura', on: 'player', spells: [1270650] },
      hits: [1270650, 1271100, 1270830],
      areas: [
        { kind: 'circle', radius: 19, around: 'caster', hits: [1271100] },
        { kind: 'circle', radius: 9.5, isOnlyAtEnd: true, hits: [1270830] },
      ],
    },
    // Three stars, which hit the whole raid.
    {
      name: 'Lunar Cascade',
      signal: { kind: 'cast', spells: [1288388], lasts: 10_000 },
      hits: [1294848],
    },
    // As Lunar Mark, but it leaves an Umbral Collapse.
    {
      name: 'Umbral Mark',
      signal: { kind: 'aura', on: 'player', spells: [1271352] },
      hits: [1271352],
    },
    {
      name: 'Umbral Collapse',
      signal: { kind: 'ground', spells: [1271567] },
      hits: [1294914],
      avoidableBy: 'all',
      areas: [{ kind: 'circle', radius: 10 }],
    },
    // As Lunar Fire.
    {
      name: 'Umbral Fire',
      signal: { kind: 'aura', on: 'player', spells: [1270651] },
      hits: [1270651, 1271047, 1271008],
      tankBusters: [1270651],
      areas: [
        { kind: 'circle', radius: 19, around: 'caster', hits: [1271047] },
        { kind: 'circle', radius: 10, isOnlyAtEnd: true, hits: [1271008] },
      ],
    },
    // It lands 3 seconds after the cast, where some of the players stood when the cast ended.
    {
      name: 'Starfall',
      signal: { kind: 'cast', spells: [1286114], lasts: 3000 },
      hits: [1294728],
      avoidableBy: 'all',
    },
    {
      name: 'Singularity',
      signal: { kind: 'cast', spells: [1293989], lasts: 15_000 },
      hits: [1293991],
    },
    // In the middle of the Singularity.
    { name: 'Gravity Well', hits: [1294928], avoidableBy: 'all' },
  ],
  phases: [
    { name: 'Moon' },
    // As long as she has her Astral Bulwark.
    { name: 'Intermission', start: { kind: 'auraStart', spell: 1271632 } },
    { name: 'Shadow', start: { kind: 'auraEnd', spell: 1271632 } },
    { name: 'Singularity', start: { kind: 'cast', spell: 1293989 } },
    // Lunar Fire. Nothing else tells that she is back in this phase after the Singularity.
    { name: 'Moon', start: { kind: 'cast', spell: 1270650 } },
  ],
};
