import type { Ability, Check } from '../check';
import { CASTING, LOST_MANA, STOPPED_CASTS } from '../common-checks';
import type { Spec } from '../spec';

const AMPLIFY_CURSE: Ability = { name: 'Amplify Curse', ids: [18288] };
const BANE_OF_AGONY: Ability = {
  name: 'Bane of Agony',
  ids: [980, 1014, 6217, 11711, 11712, 11713],
};
/** An enemy can only have one of them from each warlock. */
const BANES: Ability = {
  name: BANE_OF_AGONY.name,
  ids: [1225228, 603, ...BANE_OF_AGONY.ids],
  hasOtherNames: true,
};
const CONFLAGRATE: Ability = {
  name: 'Conflagrate',
  ids: [1293817, 1293818, 17962, 18930, 18931, 18932],
};
const CORRUPTION: Ability = {
  name: 'Corruption',
  ids: [172, 6222, 6223, 7648, 11671, 11672, 25311],
};
/** Those that help the raid: Weakness, Tongues, Recklessness and the Elements. */
const CURSES: Ability = {
  name: 'Curse of the Elements',
  hasOtherNames: true,
  ids: [
    ...[702, 1108, 6205, 7646, 11707, 11708],
    ...[1714, 11719],
    ...[704, 7658, 7659, 11717],
    ...[440892, 1311676, 1311677, 1311680],
  ],
};
const DECIMATION: Ability = { name: 'Decimation', ids: [440873] };
const DEMONIC_BRAND: Ability = { name: 'Demonic Brand', ids: [1293695, 1293696] };
const IMMOLATE: Ability = {
  name: 'Immolate',
  ids: [348, 707, 1094, 2941, 11665, 11667, 11668, 25309],
};
const SHADOWBURN: Ability = {
  name: 'Shadowburn',
  ids: [17877, 18867, 18868, 18869, 18870, 18871],
};
const SHADOW_BOLT: Ability = {
  name: 'Shadow Bolt',
  ids: [686, 695, 705, 1088, 1106, 7641, 11659, 11660, 11661, 25307],
};
/** Makes the next Shadow Bolt instant. */
const SHADOW_TRANCE: Ability = { name: 'Shadow Trance', ids: [17941] };
const SIPHON_LIFE: Ability = { name: 'Siphon Life', ids: [18265, 18879, 18880, 18881] };
const SOUL_FIRE: Ability = { name: 'Soul Fire', ids: [6353, 17924] };

const KEEP_BANE: Check = {
  kind: 'uptime',
  aura: BANES,
  on: 'enemy',
  goal: { good: 0.85, fair: 0.7 },
  advice:
    'Bane of Doom needs a minute until it does any damage. If the enemy dies before that, use Bane of Agony.',
};
const KEEP_CORRUPTION: Check = {
  kind: 'uptime',
  aura: CORRUPTION,
  on: 'enemy',
  goal: { good: 0.85, fair: 0.7 },
  advice: 'It does all of its damage over time. Renew it as soon as it ends.',
};
const KEEP_CURSE: Check = {
  kind: 'uptime',
  aura: CURSES,
  on: 'enemy',
  isShared: true,
  advice: 'A curse helps the whole raid. Agree on which warlock keeps which one there.',
};
const PET: Check = {
  kind: 'pet',
  advice: 'Your demon does a large part of your damage. Send it to the next enemy at once.',
};
const USE_AMPLIFY_CURSE: Check = {
  kind: 'use',
  ability: AMPLIFY_CURSE,
  cooldown: { seconds: 180 },
  needs: 105916,
  advice: 'It costs no time and makes your next Bane of Agony much stronger. Use it early.',
};

const AFFLICTION: Spec = {
  playerClass: 'Warlock',
  tree: 'Affliction',
  role: 'damage',
  isMelee: false,
  checks: [
    CASTING,
    KEEP_BANE,
    KEEP_CORRUPTION,
    {
      kind: 'uptime',
      aura: SIPHON_LIFE,
      on: 'enemy',
      needs: 105912,
      goal: { good: 0.85, fair: 0.7 },
      advice: 'It hurts the target and heals you. Renew it as soon as it ends.',
    },
    {
      kind: 'proc',
      aura: SHADOW_TRANCE,
      usedBy: SHADOW_BOLT,
      needs: 105914,
      goal: { good: 0.85, fair: 0.7 },
      advice:
        'Your next Shadow Bolt has no cast time. You have 10 seconds for it, so cast it at once.',
    },
    USE_AMPLIFY_CURSE,
    KEEP_CURSE,
    {
      kind: 'renewal',
      aura: BANE_OF_AGONY,
      duration: { seconds: 24 },
      rest: 3,
      advice:
        'It hurts most at its end. If you cast it again too early, you lose the best part of it.',
    },
    STOPPED_CASTS,
    LOST_MANA,
  ],
};

const DEMONOLOGY: Spec = {
  playerClass: 'Warlock',
  tree: 'Demonology',
  role: 'damage',
  isMelee: false,
  isFromGuides: true,
  checks: [
    CASTING,
    {
      kind: 'uptime',
      aura: DEMONIC_BRAND,
      on: 'enemy',
      needs: 105896,
      goal: { good: 0.8, fair: 0.6 },
      advice:
        'Searing Pain leaves it for 10 seconds, and your demon hits a target with it harder. Cast it again in time.',
    },
    KEEP_BANE,
    KEEP_CORRUPTION,
    {
      kind: 'uptime',
      aura: IMMOLATE,
      on: 'enemy',
      isOptional: true,
      goal: { good: 0.85, fair: 0.7 },
      advice: 'It is part of a build with fire spells. Renew it as soon as it ends.',
    },
    {
      kind: 'proc',
      aura: DECIMATION,
      usedBy: SOUL_FIRE,
      isKept: true,
      needs: 105897,
      // The guides disagree on whether it is better than Shadow Bolt.
      isInfo: true,
      advice:
        'If the target is below 35% of its health, your other spells make Soul Fire faster for 10 seconds. It fits best into a build with fire spells.',
    },
    // Demonic Sacrifice gives up the demon for a buff. But with Soul Link, which needs that talent, players keep one.
    { ...PET, excludedBy: 105900 },
    { ...PET, needs: 105892 },
    USE_AMPLIFY_CURSE,
    KEEP_CURSE,
    STOPPED_CASTS,
    LOST_MANA,
  ],
};

const DESTRUCTION: Spec = {
  playerClass: 'Warlock',
  tree: 'Destruction',
  role: 'damage',
  isMelee: false,
  checks: [
    CASTING,
    {
      kind: 'uptime',
      aura: IMMOLATE,
      on: 'enemy',
      goal: { good: 0.85, fair: 0.7 },
      advice:
        'Conflagrate needs it, and Incinerate is stronger with it. Renew it as soon as it ends.',
    },
    {
      kind: 'use',
      ability: CONFLAGRATE,
      cooldown: { seconds: 10 },
      needs: 105880,
      advice:
        'It has no cast time, and your shadow spells are stronger afterwards. Use it whenever it is ready.',
    },
    {
      kind: 'use',
      ability: SHADOWBURN,
      cooldown: { seconds: 15 },
      needs: 105884,
      advice:
        'It has no cast time, and your fire spells are stronger afterwards. Use it whenever it is ready.',
    },
    KEEP_BANE,
    // It comes after the other spells here.
    { ...KEEP_CORRUPTION, goal: { good: 0.75, fair: 0.55 } },
    USE_AMPLIFY_CURSE,
    KEEP_CURSE,
    STOPPED_CASTS,
    LOST_MANA,
  ],
};

export const WARLOCK_SPECS: readonly Spec[] = [AFFLICTION, DEMONOLOGY, DESTRUCTION];
