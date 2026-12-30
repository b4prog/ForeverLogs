import type { KnownBoss } from '../mechanic';

/**
 * Her breath in Classic, which has an ID for each piece of its way through the room. In WoW Forever, the breath has
 * other IDs, so perhaps no log has these. The numbers in between are no breaths.
 */
const CLASSIC_BREATH: readonly number[] = [
  ...[17097, 18609],
  ...countIds(17086, 17095),
  ...countIds(18351, 18361),
  ...countIds(18564, 18576),
  ...countIds(18578, 18607),
  ...countIds(18611, 18628),
  ...countIds(21131, 21133),
  ...countIds(21135, 21139),
  ...countIds(22267, 22268),
];

export const ONYXIA: KnownBoss = {
  name: 'Onyxia',
  isFromGuides: true,
  mechanics: [
    {
      name: 'Flame Breath',
      signal: { kind: 'cast', spells: [18435] },
      hits: [18435],
      avoidableBy: 'others',
    },
    {
      name: 'Wing Buffet',
      signal: { kind: 'cast', spells: [18500] },
      hits: [18500],
      avoidableBy: 'others',
    },
    { name: 'Cleave', hits: [19983], avoidableBy: 'others' },
    { name: 'Tail Sweep', hits: [15847], avoidableBy: 'all' },
    // From the air, on a player and whoever is near them.
    { name: 'Fireball', signal: { kind: 'cast', spells: [18392] }, hits: [18392] },
    // From the air, all the way through the room.
    {
      name: 'Breath',
      signal: { kind: 'cast', spells: [1297517] },
      hits: [1297588, ...CLASSIC_BREATH],
      avoidableBy: 'all',
    },
    // On whoever was in the way of the breath, or stands in the fire that it leaves.
    {
      name: 'Engulfing Flames',
      signal: { kind: 'aura', on: 'player', spells: [1297589] },
      hits: [1297589],
      avoidableBy: 'all',
    },
    // From Classic too.
    { name: 'Heated Ground', hits: countIds(22191, 22202), avoidableBy: 'all' },
    // The whole raid runs away in fear.
    { name: 'Bellowing Roar', signal: { kind: 'cast', spells: [22686] } },
    // From the cracks in the ground, after a Bellowing Roar.
    { name: 'Lava Eruption', hits: [1297431], avoidableBy: 'all' },
    // Around an Onyxian Lair Guard.
    {
      name: 'Blast Nova',
      signal: { kind: 'cast', spells: [1298428] },
      hits: [1298428],
      avoidableBy: 'all',
    },
    // Of a guard. For 10 seconds, its attacks also hurt whoever is near the tank.
    {
      name: 'Ignite Weapon',
      signal: { kind: 'cast', spells: [1298437], lasts: 10_000 },
      hits: [1298438],
    },
  ],
};

function countIds(first: number, last: number): number[] {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}
