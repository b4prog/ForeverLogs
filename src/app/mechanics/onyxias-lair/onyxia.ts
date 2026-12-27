import type { KnownBoss } from '../mechanic';

export const ONYXIA: KnownBoss = {
  name: 'Onyxia',
  mechanics: [
    { name: 'Flame Breath', hits: [18435], avoidableBy: 'others' },
    { name: 'Wing Buffet', hits: [18500], avoidableBy: 'others' },
    { name: 'Cleave', hits: [19983], avoidableBy: 'others' },
    { name: 'Tail Sweep', hits: [15847], avoidableBy: 'all' },
    // From the air, with an ID for each piece of its way through the room. Most of them are from Classic, and
    // no log has confirmed them yet. A few IDs in between are spells that she does not have.
    {
      name: 'Breath',
      hits: [
        1297588,
        ...countIds(17086, 17097),
        ...countIds(18351, 18361),
        ...countIds(18564, 18628),
        ...countIds(21130, 21139),
        ...countIds(22267, 22268),
      ],
      avoidableBy: 'all',
    },
    // The ground that the breath sets on fire.
    { name: 'Engulfing Flames', hits: [1297589, ...countIds(22191, 22202)], avoidableBy: 'all' },
    { name: 'Lava Eruption', hits: [1297431], avoidableBy: 'all' },
    // Around a guard.
    { name: 'Blast Nova', hits: [1298428], avoidableBy: 'all' },
  ],
};

function countIds(first: number, last: number): number[] {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}
