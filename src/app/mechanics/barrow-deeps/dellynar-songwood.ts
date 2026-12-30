import type { KnownBoss } from '../mechanic';

export const DELLYNAR_SONGWOOD: KnownBoss = {
  name: "Del'lynar Songwood",
  mechanics: [
    // It flies to the tank, and three others should be in its way to share it. When it arrives, another spell hits the
    // whole raid, which tells nothing about them.
    { name: 'Arcane Orb', signal: { kind: 'cast', spells: [1295752] }, hits: [1295764] },
    // On whoever shared an Arcane Orb. The next one would hurt them a lot more.
    {
      name: 'Arcane Vulnerability',
      signal: { kind: 'aura', on: 'player', spells: [1298674] },
    },
    // Around his Arcane Images.
    { name: 'Arcane Cascade', hits: [1295641], avoidableBy: 'all' },
    // On a random player and whoever is near them.
    {
      name: 'Runic Tempest',
      signal: { kind: 'aura', on: 'player', spells: [1295651] },
      hits: [1295659],
    },
    // He and his images cross the room.
    {
      name: 'Inexorable Advance',
      signal: { kind: 'cast', spells: [1296945], lasts: 10_000 },
      hits: [1297898],
      avoidableBy: 'all',
    },
    // What the Inexorable Advance leaves on the ground.
    { name: 'Overflowing Mana', hits: [1297905], avoidableBy: 'all' },
    // At 10% health. After that, he leaves and the fight ends.
    { name: 'Time Stop', signal: { kind: 'cast', spells: [1297966] } },
    { name: 'Open Portal', signal: { kind: 'cast', spells: [1297971] } },
  ],
};
