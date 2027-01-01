import type { KnownBoss } from '../mechanic';

/** Onyxia herself, by the ID of the creature. */
const HERSELF = '10184';

/**
 * Her breath in Classic, which has an ID for each piece of its way through the room. She still has it in WoW Forever,
 * for a raid that hides in the tunnel to the entrance. No log has all of the pieces. The numbers in between are no
 * breaths.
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
  mechanics: [
    {
      name: 'Flame Breath',
      signal: { kind: 'cast', spells: [18435] },
      hits: [18435],
      tankBusters: [18435],
      avoidableBy: 'others',
      areas: [{ kind: 'cone', angle: 60, reach: 45 }],
    },
    // Nobody but her target stood in its way yet, so no log tells how wide it is.
    {
      name: 'Wing Buffet',
      signal: { kind: 'cast', spells: [18500] },
      hits: [18500],
      avoidableBy: 'others',
    },
    // It goes on to whoever is the closest, also beside her, so it has no area.
    { name: 'Cleave', hits: [19983], tankBusters: [19983], avoidableBy: 'others' },
    // From the middle of her body, and not from her tail. The same goes for her breath and her head.
    {
      name: 'Tail Sweep',
      signal: { kind: 'cast', spells: [15847] },
      hits: [15847],
      avoidableBy: 'all',
      areas: [{ kind: 'cone', angle: 65, reach: 30, isBehind: true }],
    },
    // On the tank, once she is back on the ground.
    {
      name: 'Knock Away',
      signal: { kind: 'cast', spells: [19633] },
      hits: [19633],
      tankBusters: [19633],
    },
    // From the air, on a player and whoever is near them when the cast ends. It takes about a second to get there, but
    // nobody can run out of it any longer.
    {
      name: 'Fireball',
      signal: { kind: 'cast', spells: [18392], lasts: 1200 },
      hits: [18392],
      areas: [{ kind: 'circle', radius: 8, around: 'target' }],
    },
    // From the air, all the way through the room. It has no area: it missed players who were closer to her way than
    // others whom it hit.
    {
      name: 'Breath',
      signal: { kind: 'cast', spells: [1297517, 21131] },
      hits: [1297588, ...CLASSIC_BREATH],
      avoidableBy: 'all',
    },
    // On whoever the breath hit, for 6 seconds. No log has any damage of it.
    { name: 'Engulfing Flames', signal: { kind: 'aura', on: 'player', spells: [1297589] } },
    // She casts it right after each breath, but it has hurt nobody yet. The IDs are from Classic.
    { name: 'Heated Ground', hits: countIds(22191, 22202), avoidableBy: 'all' },
    // The whole raid runs away in fear.
    { name: 'Bellowing Roar', signal: { kind: 'cast', spells: [22686] } },
    // From the cracks in the ground, up to 2 seconds after a Bellowing Roar. The log does not tell where they are, and
    // it hit players all over the room.
    { name: 'Lava Eruption', hits: [1297431], avoidableBy: 'all' },
    // Around an Onyxian Lair Guard.
    {
      name: 'Blast Nova',
      signal: { kind: 'cast', spells: [1298428] },
      hits: [1298428],
      avoidableBy: 'all',
      areas: [{ kind: 'circle', radius: 12 }],
    },
    // Of a guard. For 10 seconds, its attacks also hurt whoever is near the tank.
    {
      name: 'Ignite Weapon',
      signal: { kind: 'cast', spells: [1298437], lasts: 10_000 },
      hits: [1298438],
      avoidableBy: 'others',
    },
    // A player whom she attacks and who is too far away, such as after the death of the tanks. That happens at once, but
    // nobody would see it if it was not there for a second.
    {
      name: 'Summon Player',
      signal: { kind: 'cast', on: 'player', spells: [20279], lasts: 1000 },
    },
  ],
  phases: [
    { name: 'On the ground' },
    // She walks to the end of the cave first, and only attacks half a minute later.
    { name: 'In the air', start: { kind: 'health', creature: HERSELF, below: 0.65 } },
    // Her first roar, at 40% health. She goes on to roar until the end.
    { name: 'Back on the ground', start: { kind: 'cast', spell: 22686 } },
  ],
};

function countIds(first: number, last: number): number[] {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}
