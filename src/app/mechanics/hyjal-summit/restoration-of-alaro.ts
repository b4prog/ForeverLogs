import type { KnownBoss } from '../mechanic';

export const RESTORATION_OF_ALARO: KnownBoss = {
  name: "The Restoration of Ala'ro",
  mechanics: [
    // Around a huntress who lost half of her health.
    {
      name: 'Lunar Rage',
      signal: { kind: 'aura', on: 'enemy', spells: [1306794] },
      hits: [1306794, 1306811],
      avoidableBy: 'all',
      areas: [{ kind: 'circle', radius: 12.5 }],
    },
    {
      name: 'Lucent Beam',
      signal: { kind: 'cast', spells: [1288490] },
      hits: [1300821],
      avoidableBy: 'all',
    },
    // A Druid of the Talon hurts Ala'ro with it.
    { name: 'Debilitate', signal: { kind: 'cast', spells: [1307882] } },
    // A Druid of the Claw has it.
    { name: 'Berserk', signal: { kind: 'aura', on: 'enemy', spells: [1331089] } },
    // The next three are the Prismatic Affliction of Elder Minderel, until the raid removes them.
    { name: 'Bloom', signal: { kind: 'aura', on: 'player', spells: [1288559] }, hits: [1288559] },
    { name: 'Wither', signal: { kind: 'aura', on: 'player', spells: [1288560] }, hits: [1288560] },
    {
      name: 'Enfeeble',
      signal: { kind: 'aura', on: 'player', spells: [1288558] },
      hits: [1290040],
      tankBusters: [1290040],
    },
    {
      name: 'Moonfire',
      signal: { kind: 'aura', on: 'player', spells: [1331079] },
      hits: [1331079],
    },
    {
      name: 'Cyclone',
      signal: { kind: 'cast', spells: [1289916] },
      hits: [1289941],
      avoidableBy: 'all',
    },
    // On the tank.
    { name: 'Faerie Fire', signal: { kind: 'aura', on: 'player', spells: [1288561] } },
    // Ala'ro freezes him.
    { name: 'Crystallize', signal: { kind: 'aura', on: 'enemy', spells: [1293889] } },
  ],
  phases: [
    { name: 'Huntresses' },
    // His Thorns Aura ends once the raid has healed Ala'ro.
    { name: 'Elder Minderel', start: { kind: 'auraEnd', spell: 1288548 } },
  ],
  // The raid has to run from the enraged Druids of the Claw, which kill almost anybody at once.
  avoidableCreatures: ['270765', '264135', '256478'],
};
