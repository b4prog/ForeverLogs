/** What a boss and its helpers do that players can avoid, by where they stand and when they move. */
export interface AvoidableAttacks {
  /**
   * The spells that nobody has to be hit by, such as a pool on the ground. These are the IDs that the
   * damage has in the log. The cast often has another one.
   */
  spells?: readonly number[];
  /**
   * The spells that always hit whoever the enemy attacks, and that everybody else can avoid, such as a
   * breath.
   */
  frontalSpells?: readonly number[];
  /** The creatures that nobody has to be hit by in melee, by their ID. */
  creatures?: readonly string[];
}

const HYJAL_SUMMIT: readonly (readonly [number, AvoidableAttacks])[] = [
  // Bandalar: Wild Slash.
  [3337, { frontalSpells: [1250494] }],
  // Ancient of Decay: Spore Explosion, and Rotting Breath in front of it.
  [3344, { spells: [1315458], frontalSpells: [1258572] }],
  // Time-Lost Battalion: Boulder Toss and Fel Fire.
  [3339, { spells: [1291088, 1313148] }],
  // Sylvestris and Stormwraith: Rain of Arrows.
  [3340, { spells: [1272606] }],
  // Gharalis the Abyssal: Rotting Spit, where it lands and the pool that it leaves.
  [3345, { spells: [1263733, 1263738] }],
  // Kathris the Haunted: Shadow Vent, and Aura of Fear right next to her.
  [3346, { spells: [1289433, 1294620] }],
  // Priestess of the Eclipse: Starfall, Collapsing Star, Umbral Collapse and Gravity Well.
  [3341, { spells: [1294728, 1271414, 1294914, 1294928] }],
  // The Restoration of Ala'ro: Lucent Beam, Lunar Rage and Cyclonic Winds. The raid has to run from the
  // enraged Druids of the Claw, which kill almost anybody at once.
  [
    3342,
    { spells: [1300821, 1306794, 1306811, 1289941], creatures: ['270765', '264135', '256478'] },
  ],
  // Tracker Stillwind: Multi-Shot and Freezing Trap, and Burning Blade in front of him.
  [3343, { spells: [1289053, 1294353], frontalSpells: [1294269] }],
  // Council of Thorns: Hurricane.
  [3347, { spells: [1289130] }],
  // Nythus the Dreambound: Breath of Decay.
  [3348, { frontalSpells: [1315237] }],
  // The Wild King: Detonate, Savage Slam and Assimilation. Chain Lightning jumps from the tank to others.
  [3349, { spells: [1269508, 1269877, 1269532, 1269048], frontalSpells: [1269904] }],
];

const BARROW_DEEPS: readonly (readonly [number, AvoidableAttacks])[] = [
  // Chillhowl: Snowlder Toss, Furious Smash and the Snowdrift that it leaves.
  [3491, { spells: [1302846, 1304936, 1305338] }],
  // Amethrax: Unstable Amethyst, and Crystal Breaker in front of him.
  [3484, { spells: [1306262], frontalSpells: [1322304] }],
  // Del'lynar Songwood: Inexorable Advance, Overflowing Mana and Arcane Cascade.
  [3487, { spells: [1297898, 1297905, 1295641] }],
  // Ravus and Darlissa: Wicked Discharge.
  [3485, { spells: [1292412] }],
  // Sonya Darkhallow: Shadow Barrage, Shadow Pool and Mark of the Raven.
  [3490, { spells: [1305053, 1305343, 1310753] }],
  // Umbrinoth: Hellfire around an Infernal and Phase Explosion around an imp. The ID of Legion Flame is
  // not known yet.
  [3488, { spells: [1295875, 1296425] }],
];

const ONYXIAS_LAIR: readonly (readonly [number, AvoidableAttacks])[] = [
  [
    1084,
    {
      spells: [
        // Deep Breath has an ID for each piece of its way through the room.
        1297588,
        ...countIds(17086, 17097),
        ...countIds(18351, 18361),
        ...countIds(18564, 18628),
        ...countIds(21130, 21139),
        // The ground that it sets on fire.
        1297589,
        ...countIds(22191, 22202),
        ...countIds(22267, 22268),
        // Tail Sweep, Lava Eruption, and Blast Nova around a guard.
        15847,
        1297431,
        1298428,
      ],
      // Flame Breath, Cleave and Wing Buffet.
      frontalSpells: [18435, 19983, 18500],
    },
  ],
];

/**
 * The avoidable attacks of each encounter, by its ID. An encounter without any is not here.
 *
 * An attack is only here if a player who stands and moves well takes none of it. So damage that also
 * depends on others is missing: what jumps to neighbors, and what somebody has to dispel or interrupt.
 *
 * The strategies come from guides that appeared after the raids opened, and most of the IDs from logs.
 */
export const AVOIDABLE_ATTACKS: ReadonlyMap<number, AvoidableAttacks> = new Map([
  ...BARROW_DEEPS,
  ...HYJAL_SUMMIT,
  ...ONYXIAS_LAIR,
]);

function countIds(first: number, last: number): number[] {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}
