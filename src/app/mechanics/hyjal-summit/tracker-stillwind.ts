import type { KnownBoss } from '../mechanic';

export const TRACKER_STILLWIND: KnownBoss = {
  name: 'Tracker Stillwind',
  mechanics: [
    {
      name: 'Multi-Shot',
      signal: { kind: 'cast', spells: [1288961], lasts: 4000 },
      hits: [1289053],
      avoidableBy: 'all',
      areas: [{ kind: 'cone', angle: 30, reach: 37 }],
    },
    // In front of him, as long as his weapons burn.
    { name: 'Burning Blade', hits: [1294269], avoidableBy: 'others' },
    {
      name: 'Serrated Barb',
      signal: { kind: 'aura', on: 'player', spells: [1287976] },
      hits: [1287976],
    },
    { name: 'Freezing Arrow', signal: { kind: 'cast', spells: [1288850] }, hits: [1288847] },
    // Where an arrow landed.
    { name: 'Freezing Trap', hits: [1294353], avoidableBy: 'all' },
    { name: 'Howling Wind', signal: { kind: 'cast', spells: [1285990] } },
    // On the tank.
    {
      name: 'Chilling Blade',
      signal: { kind: 'aura', on: 'player', spells: [1294273] },
      hits: [1294273],
    },
    // On the tank.
    {
      name: 'Pierce Armor',
      signal: { kind: 'aura', on: 'player', spells: [1288908] },
      hits: [1288908],
    },
    { name: 'Enrage', signal: { kind: 'aura', on: 'enemy', spells: [1288972] } },
    { name: 'Berserk', signal: { kind: 'aura', on: 'enemy', spells: [1289125] } },
  ],
  phases: [
    { name: 'Fire' },
    { name: 'Frost', start: { kind: 'auraStart', spell: 1294274 } },
    { name: 'Fire', start: { kind: 'auraStart', spell: 1294270 } },
  ],
};
