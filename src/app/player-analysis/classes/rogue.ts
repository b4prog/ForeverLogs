import type { Ability, Check } from '../check';
import { ATTACKING, LOST_COMBO_POINTS, LOST_ENERGY } from '../common-checks';
import type { Spec } from '../spec';

const ADRENALINE_RUSH: Ability = { name: 'Adrenaline Rush', ids: [13750] };
const BLADE_FLURRY: Ability = { name: 'Blade Flurry', ids: [13877] };
const COLD_BLOOD: Ability = { name: 'Cold Blood', ids: [14177] };
const DEADLY_POISON: Ability = {
  name: 'Deadly Poison',
  // Such as Deadly Poison IV.
  hasOtherNames: true,
  ids: [2818, 2819, 11353, 11354, 25349],
};
const DEATH_MARK: Ability = { name: 'Death Mark', ids: [1316709, 1325756, 1325757, 1325758] };
const EVISCERATE: Ability = {
  name: 'Eviscerate',
  ids: [2098, 6760, 6761, 6762, 8623, 8624, 11299, 11300, 31016],
};
const GARROTE: Ability = { name: 'Garrote', ids: [703, 8631, 8632, 8633, 11289, 11290] };
const GHOSTLY_STRIKE: Ability = { name: 'Ghostly Strike', ids: [14278] };
/** Allows a Garrote without stealth. */
const GHOSTLY_STRIKE_BUFF: Ability = { name: 'Ghostly Strike', ids: [1329326] };
const HEMORRHAGE: Ability = { name: 'Hemorrhage', ids: [16511] };
const PREMEDITATION: Ability = { name: 'Premeditation', ids: [14183] };
const PREPARATION: Ability = { name: 'Preparation', ids: [14185] };
const RUPTURE: Ability = { name: 'Rupture', ids: [1943, 8639, 8640, 11273, 11274, 11275] };
const SHANK: Ability = { name: 'Shank', ids: [1329283, 1329549] };
const SLICE_AND_DICE: Ability = { name: 'Slice and Dice', ids: [5171, 6774] };

/** The node of Death Mark. With it, combo points are better spent on other finishing moves than Slice and Dice. */
const HAS_DEATH_MARK = 110866;

const KEEP_SLICE_AND_DICE: Check = {
  kind: 'uptime',
  aura: SLICE_AND_DICE,
  on: 'player',
  advice:
    'You attack much faster with it, so it comes before all other finishing moves. A single combo point is enough to renew it.',
};
const USE_SHANK: Check = {
  kind: 'use',
  ability: SHANK,
  cooldown: { seconds: 10, talents: [{ node: 105740, seconds: [-0.4, -0.8, -1.2, -1.6, -2] }] },
  goal: { good: 0.75, fair: 0.55 },
  advice:
    'It gives you energy instead of costing any. Use it whenever it is ready, but not with a full bar.',
};
const USE_COLD_BLOOD: Check = {
  kind: 'use',
  ability: COLD_BLOOD,
  cooldown: { seconds: 180 },
  needs: 105715,
  advice:
    'It costs no time and no energy. Use it as soon as you have five combo points for an Eviscerate.',
};
const SPEND_COLD_BLOOD: Check = {
  kind: 'proc',
  aura: COLD_BLOOD,
  usedBy: EVISCERATE,
  needs: 105715,
  advice:
    'Your next strong attack is a critical hit. Make sure that it is an Eviscerate with many combo points.',
};
const KEEP_POISON: Check = {
  kind: 'uptime',
  aura: DEADLY_POISON,
  on: 'enemy',
  isOptional: true,
  goal: { good: 0.8, fair: 0.6 },
  advice:
    'It ends 12 seconds after the last hit that poisoned the enemy, and then you begin again with one stack.',
};

const ASSASSINATION: Spec = {
  playerClass: 'Rogue',
  tree: 'Assassination',
  role: 'damage',
  isMelee: true,
  checks: [
    ATTACKING,
    KEEP_SLICE_AND_DICE,
    {
      kind: 'timing',
      ability: EVISCERATE,
      when: [{ kind: 'comboPoints', points: 3 }],
      advice:
        'Each combo point makes it stronger, but not more expensive. Wait for at least three.',
    },
    USE_SHANK,
    LOST_ENERGY,
    LOST_COMBO_POINTS,
    KEEP_POISON,
    USE_COLD_BLOOD,
    SPEND_COLD_BLOOD,
  ],
};

const COMBAT: Spec = {
  playerClass: 'Rogue',
  tree: 'Combat',
  role: 'damage',
  isMelee: true,
  checks: [
    ATTACKING,
    KEEP_SLICE_AND_DICE,
    {
      kind: 'timing',
      ability: EVISCERATE,
      when: [{ kind: 'comboPoints', points: 4 }],
      advice: 'Each combo point makes it stronger, but not more expensive. Wait for at least four.',
    },
    USE_SHANK,
    LOST_ENERGY,
    LOST_COMBO_POINTS,
    KEEP_POISON,
    {
      kind: 'use',
      ability: BLADE_FLURRY,
      cooldown: { seconds: 120 },
      needs: 105728,
      advice:
        'It also helps against a single enemy, because you attack faster. Use it early, so that you can use it again.',
    },
    {
      kind: 'use',
      ability: ADRENALINE_RUSH,
      cooldown: { seconds: 300 },
      needs: 105724,
      advice:
        'Your energy comes back twice as fast. Use it together with Blade Flurry, and begin with little energy.',
    },
    USE_COLD_BLOOD,
    SPEND_COLD_BLOOD,
  ],
};

const SUBTLETY: Spec = {
  playerClass: 'Rogue',
  tree: 'Subtlety',
  role: 'damage',
  isMelee: true,
  checks: [
    ATTACKING,
    {
      kind: 'uptime',
      aura: RUPTURE,
      on: 'enemy',
      goal: { good: 0.8, fair: 0.65 },
      advice: 'It is your most important damage over time. Renew it as soon as it ends.',
    },
    {
      kind: 'timing',
      ability: RUPTURE,
      when: [{ kind: 'comboPoints', points: 4 }],
      advice: 'It lasts longer and hurts more with each combo point. Wait for at least four.',
    },
    { ...KEEP_SLICE_AND_DICE, excludedBy: HAS_DEATH_MARK },
    {
      kind: 'use',
      ability: DEATH_MARK,
      cooldown: { seconds: 10 },
      needs: HAS_DEATH_MARK,
      goal: { good: 0.6, fair: 0.4 },
      advice:
        'It repeats a part of your damage. Use it right before Rupture, with at least four combo points.',
    },
    {
      kind: 'uptime',
      aura: GARROTE,
      on: 'enemy',
      needs: HAS_DEATH_MARK,
      goal: { good: 0.8, fair: 0.65 },
      advice: 'Ghostly Strike and Vanish let you use it again in the middle of a fight.',
    },
    {
      kind: 'proc',
      aura: GHOSTLY_STRIKE_BUFF,
      usedBy: GARROTE,
      needs: 105754,
      advice: 'After Ghostly Strike, you have 7 seconds for a Garrote without stealth.',
    },
    {
      kind: 'use',
      ability: GHOSTLY_STRIKE,
      cooldown: { seconds: 20 },
      needs: 105754,
      goal: { good: 0.7, fair: 0.5 },
      advice: 'It is cheap, and it allows the next Garrote. Use it whenever it is ready.',
    },
    {
      kind: 'uptime',
      aura: HEMORRHAGE,
      on: 'enemy',
      needs: 105748,
      advice:
        'It makes your Rupture and your Garrote stronger. Use it often enough to keep it there.',
    },
    USE_SHANK,
    LOST_ENERGY,
    LOST_COMBO_POINTS,
    {
      kind: 'use',
      ability: PREMEDITATION,
      cooldown: { seconds: 120 },
      needs: 105743,
      advice: 'Two combo points for free. Use it whenever you have room for them.',
    },
    {
      kind: 'use',
      ability: PREPARATION,
      cooldown: { seconds: 600 },
      needs: 105746,
      isInfo: true,
      advice:
        'It makes Premeditation, Vanish and Ghostly Strike ready again. Use it when you have used all of them.',
    },
    KEEP_POISON,
  ],
};

export const ROGUE_SPECS: readonly Spec[] = [ASSASSINATION, COMBAT, SUBTLETY];
