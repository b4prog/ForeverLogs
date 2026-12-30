import type { KnownBoss } from '../mechanic';

export const TIME_LOST_BATTALION: KnownBoss = {
  name: 'Time-Lost Battalion',
  mechanics: [
    // Those of Vaelorian. It also hurts everybody close to Vaelorian, once for each player who carries it.
    {
      name: 'Fel Kindling',
      signal: { kind: 'aura', on: 'player', spells: [1290729] },
      hits: [1290729, 1313151],
      areas: [{ kind: 'circle', radius: 5.5, around: 'caster', hits: [1313151] }],
    },
    // The tank who carries it leaves Fel Fire on the ground.
    {
      name: 'Chaos Brand',
      signal: { kind: 'aura', on: 'player', spells: [1290793] },
      hits: [1290793],
    },
    { name: 'Fel Fire', hits: [1313148], avoidableBy: 'all' },
    { name: 'Metamorphosis', signal: { kind: 'aura', on: 'enemy', spells: [1291019] } },
    // During the Metamorphosis, on random players and whoever is near them.
    { name: 'Chaotic Attack', hits: [1294592] },
    // Those of Basaltus.
    {
      name: 'Boulder Toss',
      signal: { kind: 'cast', spells: [1291080] },
      hits: [1291088],
      avoidableBy: 'all',
    },
    // Whoever still carries it after 5 seconds cannot move, and gets hurt.
    {
      name: 'Curse of the Mountain',
      signal: { kind: 'aura', on: 'player', spells: [1313152, 1313153] },
      hits: [1313153],
    },
    {
      name: 'Avalanche Wave',
      signal: { kind: 'cast', spells: [1291107, 1291138] },
      hits: [1291107, 1291138],
    },
    // Those of Astraea. On the tank, and on the whole raid once it ends.
    {
      name: 'Phasic Rend',
      signal: { kind: 'aura', on: 'player', spells: [1291147] },
      hits: [1291146, 1294938],
    },
    {
      name: 'Prismatic Aegis',
      signal: { kind: 'aura', on: 'enemy', spells: [1291148] },
      hits: [1291152],
    },
    // If somebody dispels it, another player gets it 2 seconds later. If not, it explodes after 5 seconds.
    {
      name: 'Arcane Bloom',
      signal: { kind: 'aura', on: 'player', spells: [1313330] },
      hits: [1291143],
    },
    // Where it exploded.
    {
      name: 'Arcane Bloom',
      signal: { kind: 'ground', spells: [1291145] },
      hits: [1291383],
      avoidableBy: 'all',
    },
  ],
  phases: [
    { name: 'Vaelorian' },
    { name: 'Basaltus', start: { kind: 'joins', creature: '250080' } },
    { name: 'Astraea', start: { kind: 'joins', creature: '261790' } },
    { name: 'Vaelorian', start: { kind: 'joins', creature: '250081' } },
  ],
};
