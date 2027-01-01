import type { Check } from './check';

/** What everybody can do for the raid, whatever the class. */
export const COMMON_CHECKS: readonly Check[] = [
  {
    kind: 'dead',
    advice:
      'Nobody does damage or heals while dead. After each death, look at what led to it, and at what you could have done.',
  },
  {
    kind: 'avoidable',
    advice:
      'Somebody who moves in time avoids nearly all of this. It costs your healers mana, and sometimes your life.',
  },
  {
    kind: 'flask',
    advice: 'Have a flask for each try. It lasts two hours, and stays when you die.',
  },
  {
    kind: 'elixirs',
    isInfo: true,
    advice:
      'Several elixirs work at once, also together with a flask. Which ones help you depends on the buffs that the raid gives you.',
  },
  {
    kind: 'food',
    advice:
      'Eat something that makes you well fed before the pull. It is the cheapest buff that there is.',
  },
  {
    kind: 'potions',
    advice:
      'A potion can be used again during a long try. Drink the first one early, so that a second one fits in.',
  },
  {
    kind: 'enchants',
    advice:
      'Each enchantment is a small gain for every fight. The Argent Dawn also sells some for the shoulders, but they only give resistance, so they do not count here.',
  },
];

/** For those who do damage with spells. */
export const CASTING: Check = {
  kind: 'casting',
  advice:
    'Time without a cast is lost damage. Begin the next spell as soon as the last one ends, and only move as far as you have to.',
};

export const STOPPED_CASTS: Check = {
  kind: 'stoppedCasts',
  advice:
    'The time of a stopped cast is lost. Look ahead to when you have to move, and cast something short or instant before that.',
};

/** For those who fight with a melee weapon. */
export const ATTACKING: Check = {
  kind: 'attacking',
  advice:
    'Your weapon only hits while you stand next to an enemy and look at it. Get back to it as soon as it is safe.',
};

export const LOST_ENERGY: Check = {
  kind: 'loss',
  resource: 'energy',
  advice:
    'Energy comes back all the time, but not while the bar is full. Use the next attack before that.',
};

/** For those who pay with mana. It is no mistake to have a full bar if the mana lasts anyway. */
export const LOST_MANA: Check = {
  kind: 'loss',
  resource: 'mana',
  isInfo: true,
  advice:
    'No mana comes back while the bar is full. If you run out of it later, use more of it early, and keep potions until there is room for them.',
};

export const LOST_COMBO_POINTS: Check = {
  kind: 'comboPoints',
  advice:
    'A target has room for five combo points. Use a finishing move first if the next attack would give more.',
};

/** What a healer does with mana and time. How much of it is right depends on the damage that the raid takes. */
export const HEALING: readonly Check[] = [
  {
    kind: 'casting',
    isInfo: true,
    advice:
      'Nobody has to heal all the time. But in a fight with a lot of damage, a long pause costs lives.',
  },
  {
    kind: 'overhealing',
    isInfo: true,
    advice:
      'Several healers for the same player always waste some healing. If you run out of mana, use lower ranks, and stop heals that nobody needs anymore.',
  },
  {
    kind: 'mana',
    isInfo: true,
    advice:
      'Mana that is left after a kill could have been healing. If you often have a lot of it, use higher ranks.',
  },
  LOST_MANA,
  {
    kind: 'stoppedCasts',
    isInfo: true,
    advice:
      'It is right to stop a heal that nobody needs. If you have to move, prefer one without a cast time.',
  },
];
