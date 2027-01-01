/**
 * The IDs of what a player eats or drinks for a fight. They are the IDs of the effects, as the log has them. The lists
 * are complete for version 1.60.1 of the game, without what does not help in a raid, such as a draught to breathe water.
 */

/**
 * Effects with their English names, by ID. Visitors see the name that the log has instead. But for one from before the
 * recording, it only has the ID.
 */
export type Consumables = ReadonlyMap<number, string>;

/** So far, this came with each effect that the game calls Well Fed, whatever the food was. */
export const WELL_FED = 1243969;

/**
 * The effects that the game calls Well Fed, which nearly every food gives. The local logs only have ten of them, and
 * none from a feast. The others are here in case they come without the one above.
 */
const WELL_FED_EFFECTS = [
  19705, 19706, 19708, 19709, 19710, 19711, 24799, 24870, 25694, 25941, 1225778, 1225779, 1225780,
  1225782, 1248406, 1248420, 1248421, 1248422, 1248688, 1249519, 1249520, 1249521, 1249523, 1249907,
  1249926, 1249927, 1294007, 1302064, 1319310,
];

/**
 * What a player gets from a meal. Rum and the treats of festivals, such as Toasted Smorc, are not here, because they
 * come on top of a meal. Dragonbreath Chili and the Fizzy Energy Drink are not here either, because the log never tells
 * about them.
 */
export const FOODS: Consumables = new Map([
  ...[WELL_FED, ...WELL_FED_EFFECTS].map((id): [number, string] => [id, 'Well Fed']),
  [18125, 'Blessed Sunfruit'],
  [18141, 'Blessed Sunfruit Juice'],
  // From Windblossom Berries.
  [18191, 'Increased Stamina'],
  [23697, 'Alterac Spring Water'],
  // From Dirge's Kickin' Chimaerok Chops.
  [25661, 'Increased Stamina'],
  // From Darkclaw Bisque.
  [470361, 'Increased Spell Damage'],
  // From Smoked Redgill.
  [470367, 'Increased Healing Power'],
]);

/** A player can only have one at a time. Petrification is not here, because it turns the player to stone. */
export const FLASKS: Consumables = new Map([
  [17626, 'Flask of the Titans'],
  [17627, 'Distilled Wisdom'],
  [17628, 'Supreme Power'],
  [17629, 'Chromatic Resistance'],
  [1293740, 'Flask of Natural Accuracy'],
  [1293741, 'Flask of Natural Aggression'],
  [1293742, 'Flask of Natural Precision'],
  [1293743, 'Flask of Natural Accuracy'],
]);

/**
 * All elixirs that help in a fight, also those for a lower level. The Zanza potions are here too, because they last as
 * long as a flask. A player can have any number of elixirs at once, also together with a flask.
 */
export const ELIXIRS: Consumables = new Map([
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
  [8212, 'Enlarge'],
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
  [24382, 'Spirit of Zanza'],
  [24383, 'Swiftness of Zanza'],
  [24417, 'Sheen of Zanza'],
  [27652, 'Elixir of Resistance'],
  [27653, 'Elixir of Dodging'],
  [426606, 'Speak with the Dead?'],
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

/** All potions that a player can drink in a raid, and what a player uses up in the same way. */
export const POTIONS: ReadonlySet<number> = new Set([
  ...[437, 438, 439, 440, 441, 806, 2023, 2024, 2370, 2379, 2380, 3169, 3592, 3680, 4042, 4941],
  ...[6612, 6613, 6615, 7233, 7239, 7242, 7245, 7254, 7840, 11350, 11359, 11364, 11387, 11392],
  ...[11406, 11903, 15822, 17528, 17530, 17531, 17534, 17540, 17543, 17544, 17545, 17546, 17548],
  ...[17549, 17550, 22729, 24360, 24364, 26677, 29236, 440505, 450105, 450106, 450107, 1231578],
  ...[1244863, 1244864, 1244865, 1244866, 1244867, 1250889, 1251919, 1251922, 1251923, 1251924],
  ...[1251931, 1251932, 1251933, 1251935, 1251936, 1251937, 1251938, 1251940, 1251942, 1251944],
  ...[1251945, 1251946, 1251947, 1251948, 1251986, 1252525, 1252554, 1252558, 1252559, 1295688],
  ...[1312698, 1312702],
  // These share the cooldown of the potions, such as Light of Elune.
  ...[6724, 18832, 1259231, 1295608],
  // These share another one, such as runes, mana gems, healthstones and Thistle Tea.
  ...[1138, 5405, 5720, 5723, 6262, 6263, 7396, 8070, 9512, 10052, 10057, 10058, 11732, 15229],
  ...[15700, 15701, 16666, 19199, 21955, 23468, 23469, 23470, 23471, 23472, 23473, 23474, 23475],
  ...[23476, 23477, 27869, 29432, 1297671, 1337178],
]);
