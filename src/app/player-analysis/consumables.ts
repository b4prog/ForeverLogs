/** The IDs of what a player eats or drinks for a fight. They are the IDs of the effects, as the log has them. */

/** The same effect for every food. */
export const WELL_FED = 1243969;

/**
 * The flasks and the elixirs with their English names, by the ID of the effect. Visitors see the name that the log has
 * instead. But for one from before the recording, it only has the ID.
 */
export type Drinks = ReadonlyMap<number, string>;

export const FLASKS: Drinks = new Map([
  [17626, 'Flask of the Titans'],
  [17627, 'Distilled Wisdom'],
  [17628, 'Supreme Power'],
  [17629, 'Chromatic Resistance'],
  [1293740, 'Flask of Natural Accuracy'],
  [1293741, 'Flask of Natural Aggression'],
  [1293742, 'Flask of Natural Precision'],
  [1293743, 'Flask of Natural Accuracy'],
]);

/** All elixirs that help in a fight, also those for a lower level. */
export const ELIXIRS: Drinks = new Map([
  [673, 'Elixir of Minor Defense'],
  [2367, 'Lesser Strength'],
  [2374, 'Lesser Agility'],
  [2378, 'Health'],
  [3160, 'Agility'],
  [3164, 'Strength'],
  [3166, 'Lesser Intellect'],
  [3219, "Minor Troll's Blood Elixir"],
  [3220, 'Armor'],
  [3222, "Lesser Troll's Blood Elixir"],
  [3223, "Troll's Blood Elixir"],
  [3593, 'Health II'],
  [7844, 'Fire Power'],
  [11328, 'Agility'],
  [11334, 'Greater Agility'],
  [11348, 'Greater Armor'],
  [11349, 'Armor'],
  [11371, 'Gift of Arthas'],
  [11390, 'Arcane Elixir'],
  [11396, 'Greater Intellect'],
  [11405, 'Greater Strength'],
  [11474, 'Shadow Power'],
  [17038, 'Winterfall Firewater'],
  [17535, 'Elixir of the Sages'],
  [17537, 'Elixir of Brute Force'],
  [17538, 'Elixir of the Mongoose'],
  [17539, 'Greater Arcane Elixir'],
  [21920, 'Frost Power'],
  [24361, "Major Troll's Blood Elixir"],
  [24363, 'Mana Regeneration'],
  [439959, 'Lesser Arcane Elixir'],
  [1245244, 'Minor Arcane Elixir'],
  [1245249, 'Elixir of Minor Force'],
  [1250918, 'Elixir of Cunning'],
  [1250920, 'Elixir of the Phalanx'],
  [1250922, "Minor Cleric's Elixir"],
  [1250924, "Lesser Cleric's Elixir"],
  [1250925, "Cleric's Elixir"],
  [1250926, "Greater Cleric's Elixir"],
  [1250928, 'Elixir of Fortitude'],
  [1250931, 'Elixir of Greater Fortitude'],
  [1250932, 'Elixir of Wicked Regeneration'],
  [1250940, 'Elixir of the Owl'],
  [1250941, 'Elixir of Sages'],
  [1250942, 'Minor Mageblood Elixir'],
  [1250944, 'Lesser Mageblood Elixir'],
  [1250948, 'Greater Mageblood Elixir'],
  [1250971, 'Lesser Arcane Elixir'],
  [1250972, 'Elixir of Nature Power'],
  [1250974, 'Elixir of Minor Spirit'],
  [1250976, 'Elixir of Lesser Spirit'],
  [1250978, 'Elixir of Spirit'],
  [1250979, 'Elixir of Greater Spirit'],
  [1250981, 'Elixir of the Whale'],
  [1250984, 'Elixir of Strength'],
  [1250985, 'Elixir of Ferocity'],
  [1250986, 'Elixir of the Grizzly'],
  [1250988, 'Elixir of Lesser Intellect'],
  [1250989, 'Elixir of Intellect'],
  [1310077, 'Holy Power'],
  [1327736, 'Elixir of Endless Intellect'],
  [1327737, 'Elixir of Endless Power'],
  [1327738, 'Elixir of Endless Healing'],
  [1327751, 'Elixir of Endless Rapidity'],
  [1327753, 'Elixir of Endless Opportunity'],
  [1328032, 'Elixir of Endless Mana'],
]);

/** Potions, and what has a cooldown of its own, such as runes, mana gems, healthstones and Thistle Tea. */
export const POTIONS: ReadonlySet<number> = new Set([
  ...[437, 438, 439, 440, 441, 806, 2023, 2024, 2370, 2379, 2380, 3169, 4042, 4941],
  ...[6612, 6613, 6615, 7233, 7239, 7242, 7245, 7254, 11359, 11364, 11387, 11406, 11903],
  ...[17528, 17530, 17531, 17534, 17540, 17543, 17544, 17545, 17546, 17548, 17549, 17550],
  ...[22729, 24364, 1231578, 1244863, 1244864, 1244865, 1244866, 1244867],
  ...[1251919, 1251922, 1251923, 1251924, 1251931, 1251932],
  ...[1251933, 1251935, 1251936, 1251937, 1251938, 1251940],
  ...[1251942, 1251944, 1251945, 1251946, 1251947, 1251948],
  ...[1251986, 1252525, 1252554, 1252558, 1252559, 1295688, 1312698, 1312702],
  ...[9512, 10052, 10057, 10058, 15700, 15701, 16666, 18385, 27869],
  ...[5720, 5723, 6262, 6263, 11732, 23468, 23469, 23470, 23471, 23472, 23473, 23474],
  ...[23475, 23476, 23477],
]);
