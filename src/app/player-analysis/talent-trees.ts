import type { PlayerClass } from '../combat-log/fight';
import type { Talent } from '../combat-log/log-event';

/** One of the three talent trees of a class. */
interface TalentTree {
  /** In English. */
  name: string;
  /** The nodes that it has: from the first to the last one of each group. */
  nodes: readonly (readonly [first: number, last: number])[];
}

/** The trees of each class, from left to right. No node of another tree is within these numbers. */
const TREES: Readonly<Record<PlayerClass, readonly TalentTree[]>> = {
  Druid: [
    {
      name: 'Balance',
      nodes: [
        [104923, 104937],
        [110844, 110844],
      ],
    },
    {
      name: 'Feral',
      nodes: [
        [104938, 104956],
        [113563, 113563],
      ],
    },
    {
      name: 'Restoration',
      nodes: [
        [104909, 104922],
        [104957, 104958],
      ],
    },
  ],
  Hunter: [
    { name: 'Beast Mastery', nodes: [[104960, 104976]] },
    {
      name: 'Marksmanship',
      nodes: [
        [104997, 105013],
        [110870, 110870],
      ],
    },
    {
      name: 'Survival',
      nodes: [
        [104981, 104996],
        [110859, 110861],
      ],
    },
  ],
  Mage: [
    {
      name: 'Arcane',
      nodes: [
        [105798, 105815],
        [113627, 113627],
      ],
    },
    { name: 'Fire', nodes: [[105781, 105797]] },
    { name: 'Frost', nodes: [[105762, 105780]] },
  ],
  Paladin: [
    {
      name: 'Holy',
      nodes: [
        [105320, 105330],
        [105333, 105335],
        [105704, 105704],
        [110871, 110873],
        [113630, 113631],
      ],
    },
    {
      name: 'Protection',
      nodes: [
        [105332, 105332],
        [105625, 105639],
        [110874, 110875],
        [110878, 110879],
      ],
    },
    {
      name: 'Retribution',
      nodes: [
        [105331, 105331],
        [105692, 105703],
        [105705, 105707],
        [110882, 110882],
        [113629, 113629],
      ],
    },
  ],
  Priest: [
    {
      name: 'Discipline',
      nodes: [
        [105834, 105850],
        [110852, 110853],
      ],
    },
    {
      name: 'Holy',
      nodes: [
        [105851, 105867],
        [110855, 110855],
      ],
    },
    {
      name: 'Shadow',
      nodes: [
        [105817, 105833],
        [110851, 110851],
        [110854, 110854],
      ],
    },
  ],
  Rogue: [
    {
      name: 'Assassination',
      nodes: [
        [105709, 105718],
        [105720, 105723],
        [105739, 105739],
        [105742, 105742],
        [113633, 113633],
      ],
    },
    {
      name: 'Combat',
      nodes: [
        [105708, 105708],
        [105719, 105719],
        [105724, 105738],
        [105740, 105741],
        [105759, 105759],
        [108100, 108100],
        [113398, 113398],
        [113635, 113635],
      ],
    },
    {
      name: 'Subtlety',
      nodes: [
        [105743, 105757],
        [105760, 105761],
        [110866, 110867],
      ],
    },
  ],
  Shaman: [
    { name: 'Elemental', nodes: [[104758, 104773]] },
    { name: 'Enhancement', nodes: [[104740, 104757]] },
    { name: 'Restoration', nodes: [[104724, 104739]] },
  ],
  Warlock: [
    {
      name: 'Affliction',
      nodes: [
        [105909, 105925],
        [110876, 110876],
      ],
    },
    { name: 'Demonology', nodes: [[105890, 105908]] },
    { name: 'Destruction', nodes: [[105874, 105889]] },
  ],
  Warrior: [
    {
      name: 'Arms',
      nodes: [
        [105941, 105952],
        [105954, 105958],
        [110524, 110524],
        [110858, 110858],
      ],
    },
    {
      name: 'Fury',
      nodes: [
        [105926, 105939],
        [105953, 105953],
        [105977, 105978],
        [110857, 110857],
        [113569, 113569],
        [113636, 113636],
      ],
    },
    {
      name: 'Protection',
      nodes: [
        [105959, 105976],
        [110856, 110856],
        [113570, 113570],
      ],
    },
  ],
};

/** The points that a player has in a tree. */
export interface TreePoints {
  /** The name of the tree, in English. */
  tree: string;
  points: number;
}

/** Tells how a player divided the talent points between the trees, from left to right. */
export function countPoints(playerClass: PlayerClass, talents: readonly Talent[]): TreePoints[] {
  return TREES[playerClass].map(({ name, nodes }) => {
    const own = talents.filter(({ nodeId }) =>
      nodes.some(([first, last]) => first <= nodeId && nodeId <= last),
    );
    return { tree: name, points: own.reduce((sum, { rank }) => sum + rank, 0) };
  });
}
