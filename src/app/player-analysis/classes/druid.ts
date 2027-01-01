import type { Ability, Check } from '../check';
import {
  ATTACKING,
  CASTING,
  HEALING,
  LOST_COMBO_POINTS,
  LOST_ENERGY,
  LOST_MANA,
  STOPPED_CASTS,
} from '../common-checks';
import type { Spec } from '../spec';

const BARKSKIN: Ability = { name: 'Barkskin', ids: [22812] };
/** With Dire Bear Form. */
const BEAR_FORM: Ability = { name: 'Bear Form', ids: [5487, 9634], hasOtherNames: true };
const CAT_FORM: Ability = { name: 'Cat Form', ids: [768] };
/** With Demoralizing Shout, which does the same. */
const DEMORALIZING_ROAR: Ability = {
  name: 'Demoralizing Roar',
  hasOtherNames: true,
  ids: [...[1160, 6190, 11554, 11555, 11556], ...[99, 1735, 9490, 9747, 9898]],
};
const ECLIPSE: Ability = { name: 'Eclipse', ids: [408255] };
const FAERIE_FIRE: Ability = { name: 'Faerie Fire', ids: [770, 778, 9749, 9907] };
const FRENZIED_REGENERATION: Ability = { name: 'Frenzied Regeneration', ids: [22842, 22845] };
const INNERVATE: Ability = { name: 'Innervate', ids: [29166] };
const INSECT_SWARM: Ability = {
  name: 'Insect Swarm',
  ids: [5570, 24974, 24975, 24976, 24977],
};
const LACERATE: Ability = {
  name: 'Lacerate',
  ids: [414647, 414644, 1328617, 1328616, 1235826, 1235827],
};
const MOONFIRE: Ability = {
  name: 'Moonfire',
  ids: [8921, 8924, 8925, 8926, 8927, 8928, 8929, 9833, 9834, 9835],
};
const MOONKIN_FORM: Ability = { name: 'Moonkin Form', ids: [24858] };
const NATURES_SWIFTNESS: Ability = { name: "Nature's Swiftness", ids: [17116] };
const PRIMAL_BITE: Ability = { name: 'Primal Bite', ids: [407995, 1238069, 1238070] };
const RAKE: Ability = { name: 'Rake', ids: [1822, 1823, 1824, 9904] };
const REBIRTH: Ability = { name: 'Rebirth', ids: [20484, 20739, 20742, 20747, 20748] };
const REJUVENATION: Ability = {
  name: 'Rejuvenation',
  ids: [774, 1058, 1430, 2090, 2091, 3627, 8910, 9839, 9840, 9841, 25299],
};
const RIP: Ability = { name: 'Rip', ids: [1079, 9492, 9493, 9752, 9894, 9896] };
const SHIFTING_POWER: Ability = { name: 'Shifting Power', ids: [1322605] };
const STARFIRE: Ability = {
  name: 'Starfire',
  ids: [2912, 8949, 8950, 8951, 9875, 9876, 25298],
};
const SWIFTMEND: Ability = { name: 'Swiftmend', ids: [18562] };
const WILD_GROWTH: Ability = { name: 'Wild Growth', ids: [408120, 1238214, 1238215] };

/** One druid is enough for the raid. */
const KEEP_FAERIE_FIRE: Check = {
  kind: 'uptime',
  aura: FAERIE_FIRE,
  on: 'enemy',
  isShared: true,
  goal: { good: 0.8, fair: 0.5 },
  advice: 'It lowers the armor of the boss for everybody. Agree on which druid renews it.',
};
const SHOW_INNERVATE: Check = {
  kind: 'use',
  ability: INNERVATE,
  cooldown: { seconds: 360 },
  isInfo: true,
  advice: 'Cast it early in a long fight, on yourself or on a healer who will need the mana.',
};

const BALANCE: Spec = {
  playerClass: 'Druid',
  tree: 'Balance',
  role: 'damage',
  isMelee: false,
  checks: [
    CASTING,
    {
      kind: 'timing',
      ability: STARFIRE,
      when: [{ kind: 'buff', aura: ECLIPSE }],
      needs: 104935,
      advice:
        'Each Wrath makes your next two Starfires faster. Cast Wrath again as soon as you have used both.',
    },
    {
      kind: 'uptime',
      aura: MOONFIRE,
      on: 'enemy',
      goal: { good: 0.85, fair: 0.7 },
      advice:
        'It does most of its damage over time. Renew it as soon as it ends, best while you move.',
    },
    {
      kind: 'uptime',
      aura: INSECT_SWARM,
      on: 'enemy',
      needs: 104930,
      goal: { good: 0.85, fair: 0.7 },
      advice:
        'The boss also misses more often with it. Renew it as soon as it ends, best while you move.',
    },
    STOPPED_CASTS,
    {
      kind: 'uptime',
      aura: MOONKIN_FORM,
      on: 'player',
      needs: 104937,
      isOptional: true,
      goal: { good: 0.95, fair: 0.85 },
      advice: 'It makes you and your group stronger. After a heal, change back at once.',
    },
    KEEP_FAERIE_FIRE,
    SHOW_INNERVATE,
    LOST_MANA,
  ],
};

const FERAL_DAMAGE: Spec = {
  playerClass: 'Druid',
  tree: 'Feral',
  role: 'damage',
  isMelee: true,
  form: CAT_FORM,
  checks: [
    ATTACKING,
    {
      kind: 'uptime',
      aura: RIP,
      on: 'enemy',
      goal: { good: 0.5, fair: 0.3 },
      advice: 'It is your best finishing move. Have five combo points ready when it ends.',
    },
    {
      kind: 'uptime',
      aura: RAKE,
      on: 'enemy',
      goal: { good: 0.6, fair: 0.4 },
      advice: 'It does most of its damage over time. Renew it as soon as it ends.',
    },
    {
      kind: 'timing',
      ability: RIP,
      when: [{ kind: 'comboPoints', points: 5 }],
      advice:
        'It lasts just as long with fewer combo points, but it hurts much less. Wait for five.',
    },
    {
      kind: 'use',
      ability: SHIFTING_POWER,
      cooldown: { seconds: 8 },
      needs: 113563,
      goal: { good: 0.55, fair: 0.35 },
      advice:
        'It turns mana into energy. Use it whenever it is ready and you have room for the energy.',
    },
    LOST_ENERGY,
    LOST_COMBO_POINTS,
    KEEP_FAERIE_FIRE,
    SHOW_INNERVATE,
  ],
};

const FERAL_TANK: Spec = {
  playerClass: 'Druid',
  tree: 'Feral',
  role: 'tank',
  isMelee: true,
  form: BEAR_FORM,
  checks: [
    {
      kind: 'use',
      ability: PRIMAL_BITE,
      cooldown: { seconds: 6 },
      needs: 104956,
      goal: { good: 0.7, fair: 0.5 },
      advice: 'It is your best attack for threat. Use it whenever it is ready.',
    },
    {
      kind: 'uptime',
      aura: LACERATE,
      on: 'enemy',
      stacks: 5,
      needs: 104949,
      goal: { good: 0.8, fair: 0.55 },
      advice:
        'Build five stacks at the start, and never let them end. Later, renew them only in time.',
    },
    {
      kind: 'uptime',
      aura: DEMORALIZING_ROAR,
      on: 'enemy',
      isShared: true,
      goal: { good: 0.8, fair: 0.5 },
      advice:
        'It makes the attacks of all enemies around you weaker. If a warrior shouts instead, you can leave it out.',
    },
    KEEP_FAERIE_FIRE,
    {
      kind: 'use',
      ability: BARKSKIN,
      cooldown: { seconds: 60 },
      whileAttacked: true,
      goal: { good: 0.5, fair: 0.25 },
      advice:
        'You take less damage for 15 seconds. Use it often, best before you expect hard hits.',
    },
    ATTACKING,
    {
      kind: 'loss',
      resource: 'rage',
      change: { of: 'form', auras: BEAR_FORM },
      // Each hit that a tank takes gives rage too.
      goal: { good: 0.25, fair: 0.4 },
      advice:
        'A full bar has no room for the rage of your hits, and you lose all of it when you leave the form. Spend it first, such as on Maul.',
    },
    {
      kind: 'use',
      ability: FRENZIED_REGENERATION,
      cooldown: { seconds: 180 },
      isInfo: true,
      advice: 'It turns rage into health. Use it with a full bar when your health is low.',
    },
  ],
};

const RESTORATION: Spec = {
  playerClass: 'Druid',
  tree: 'Restoration',
  role: 'healer',
  isMelee: false,
  checks: [
    {
      kind: 'use',
      ability: WILD_GROWTH,
      // With the time of its cast.
      cooldown: { seconds: 8.5 },
      needs: 104910,
      goal: { good: 0.3, fair: 0.15 },
      advice: 'It heals a whole group at once. Use it often in fights with damage on the raid.',
    },
    {
      kind: 'use',
      ability: SWIFTMEND,
      cooldown: { seconds: 15 },
      needs: 104912,
      goal: { good: 0.4, fair: 0.2 },
      advice:
        'It heals a player with your Rejuvenation or Regrowth at once. Do not keep it for later too long.',
    },
    {
      kind: 'uptime',
      aura: REJUVENATION,
      on: 'raid',
      goal: { good: 0.8, fair: 0.6 },
      advice: 'It also heals while you do something else. Keep it at least on the tank.',
    },
    {
      kind: 'use',
      ability: NATURES_SWIFTNESS,
      cooldown: { seconds: 180 },
      needs: 104921,
      isInfo: true,
      advice:
        'Together with Healing Touch, it saves a player who is about to die. A macro makes this one key.',
    },
    SHOW_INNERVATE,
    {
      kind: 'use',
      ability: REBIRTH,
      cooldown: { seconds: 1800 },
      isInfo: true,
      advice: 'It brings a dead player back in the middle of a fight. Agree on who gets it.',
    },
    ...HEALING,
  ],
};

export const DRUID_SPECS: readonly Spec[] = [BALANCE, FERAL_DAMAGE, FERAL_TANK, RESTORATION];
