import type { Ability, Check } from '../check';
import { ATTACKING, LOST_MANA, STOPPED_CASTS } from '../common-checks';
import type { Spec } from '../spec';

const AIMED_SHOT: Ability = {
  name: 'Aimed Shot',
  ids: [19434, 20900, 20901, 20902, 20903, 20904],
};
const ARCANE_SHOT: Ability = {
  name: 'Arcane Shot',
  ids: [3044, 14281, 14282, 14283, 14284, 14285, 14286, 14287],
};
const ASPECT_OF_THE_HAWK: Ability = {
  name: 'Aspect of the Hawk',
  ids: [13165, 14318, 14319, 14320, 14321, 14322, 25296],
};
const BESTIAL_WRATH: Ability = { name: 'Bestial Wrath', ids: [19574] };
const HUNTERS_MARK: Ability = { name: "Hunter's Mark", ids: [1130, 14323, 14324, 14325] };
const IMMOLATION_TRAP: Ability = {
  name: 'Immolation Trap',
  ids: [13795, 14302, 14303, 14304, 14305],
};
const LACERATE: Ability = { name: 'Lacerate', ids: [24118, 24119, 24120, 1299332] };
const MONGOOSE_BITE: Ability = { name: 'Mongoose Bite', ids: [1495, 14269, 14270, 14271] };
const MULTI_SHOT: Ability = { name: 'Multi-Shot', ids: [2643] };
const RAPID_FIRE: Ability = { name: 'Rapid Fire', ids: [3045] };
const RAPTOR_STRIKE: Ability = {
  name: 'Raptor Strike',
  ids: [2973, 14260, 14261, 14262, 14263, 14264, 14265, 14266],
};
const SERPENT_STING: Ability = {
  name: 'Serpent Sting',
  ids: [1978, 13549, 13550, 13551, 13552, 13553, 13554, 13555, 25295],
};
const SNIPER_SHOT: Ability = { name: 'Sniper Shot', ids: [1310687, 1310785, 1310786] };
const STRIDER_KICK: Ability = { name: 'Strider Kick', ids: [1317257] };
const SUMMON_HAWK: Ability = {
  name: 'Summon Hawk',
  ids: [1293241, 1293525, 1293526, 1293527],
};
const TRUESHOT_AURA: Ability = { name: 'Trueshot Aura', ids: [19506, 20905, 20906] };

const SHOOTING: Check = {
  kind: 'attacking',
  isShooting: true,
  advice:
    'Auto Shot is a large part of your damage. Stay in range of an enemy, but not next to it, and stand still when the next shot is due.',
};
const USE_AIMED_SHOT: Check = {
  kind: 'use',
  // They share a cooldown.
  ability: { ...AIMED_SHOT, ids: [...MULTI_SHOT.ids, ...AIMED_SHOT.ids], hasOtherNames: true },
  // With the time of its cast.
  cooldown: { seconds: 7.5 },
  goal: { good: 0.6, fair: 0.4 },
  advice:
    'Begin it right after an Auto Shot. While you move or if there are several enemies, use Multi-Shot instead, which shares its cooldown.',
};
const KEEP_SERPENT_STING: Check = {
  kind: 'uptime',
  aura: SERPENT_STING,
  on: 'enemy',
  goal: { good: 0.75, fair: 0.55 },
  advice:
    'It does a lot of damage for its mana, but only if it stays there. Renew it as soon as it ends.',
};
const USE_RAPID_FIRE: Check = {
  kind: 'use',
  ability: RAPID_FIRE,
  cooldown: { seconds: 300, talents: [{ node: 105005, seconds: [-60, -120] }] },
  advice: 'You shoot much faster for 15 seconds. Use it early, so that you can use it again.',
};
const KEEP_HUNTERS_MARK: Check = {
  kind: 'uptime',
  aura: HUNTERS_MARK,
  on: 'enemy',
  isShared: true,
  goal: { good: 0.8, fair: 0.6 },
  advice: 'All hunters do more damage to an enemy with it. Agree on who casts it on the next one.',
};
const KEEP_ASPECT: Check = {
  kind: 'uptime',
  aura: ASPECT_OF_THE_HAWK,
  on: 'player',
  isOptional: true,
  advice: 'It is a lot of attack power. After you ran with another aspect, change back at once.',
};
const PET: Check = {
  kind: 'pet',
  advice: 'Send your pet to the next enemy at once, and heal it before it dies.',
};

const BEAST_MASTERY: Spec = {
  playerClass: 'Hunter',
  tree: 'Beast Mastery',
  role: 'damage',
  isMelee: false,
  checks: [
    SHOOTING,
    {
      kind: 'use',
      // They share a cooldown.
      ability: {
        name: SUMMON_HAWK.name,
        ids: [...ARCANE_SHOT.ids, ...SUMMON_HAWK.ids],
        hasOtherNames: true,
      },
      cooldown: { seconds: 6 },
      needs: 104966,
      goal: { good: 0.7, fair: 0.5 },
      advice:
        'A hawk attacks for 18 seconds, and you can have two of them. If you already have two, use Arcane Shot instead, which shares its cooldown.',
    },
    PET,
    {
      kind: 'use',
      ability: BESTIAL_WRATH,
      cooldown: { seconds: 120 },
      needs: 104961,
      advice:
        'Your pet does much more damage for 18 seconds. Use it as soon as your pet hits the boss.',
    },
    USE_AIMED_SHOT,
    KEEP_SERPENT_STING,
    USE_RAPID_FIRE,
    KEEP_HUNTERS_MARK,
    KEEP_ASPECT,
    LOST_MANA,
  ],
};

const MARKSMANSHIP: Spec = {
  playerClass: 'Hunter',
  tree: 'Marksmanship',
  role: 'damage',
  isMelee: false,
  checks: [
    SHOOTING,
    {
      kind: 'use',
      ability: SNIPER_SHOT,
      // With the time of its cast.
      cooldown: { seconds: 18 },
      needs: 104997,
      goal: { good: 0.55, fair: 0.35 },
      advice:
        'It is your strongest shot, but you have to stand still for it. Plan your steps around it.',
    },
    USE_AIMED_SHOT,
    {
      kind: 'use',
      ability: ARCANE_SHOT,
      cooldown: {
        seconds: 6,
        talents: [{ node: 105006, seconds: [-0.3, -0.6, -0.9, -1.2, -1.5] }],
      },
      goal: { good: 0.4, fair: 0.2 },
      advice: 'It has no cast time, so you can always use it, also while you move.',
    },
    KEEP_SERPENT_STING,
    USE_RAPID_FIRE,
    KEEP_HUNTERS_MARK,
    KEEP_ASPECT,
    { ...PET, excludedBy: 105007 },
    {
      kind: 'uptime',
      aura: TRUESHOT_AURA,
      on: 'player',
      needs: 105004,
      advice: 'It helps all hunters around you. Cast it again after a death.',
    },
    STOPPED_CASTS,
    LOST_MANA,
  ],
};

const SURVIVAL: Spec = {
  playerClass: 'Hunter',
  tree: 'Survival',
  role: 'damage',
  isMelee: false,
  isFromGuides: true,
  checks: [
    {
      kind: 'use',
      ability: RAPTOR_STRIKE,
      cooldown: { seconds: 6 },
      isMelee: true,
      goal: { good: 0.7, fair: 0.5 },
      advice: 'It is the attack to go to the boss for. Use it each time that you are next to it.',
    },
    {
      kind: 'use',
      ability: MONGOOSE_BITE,
      cooldown: { seconds: 5 },
      needs: 104985,
      isMelee: true,
      goal: { good: 0.5, fair: 0.3 },
      advice:
        "Your attacks on an enemy with Hunter's Mark allow it now and then. Use it as soon as it lights up.",
    },
    {
      kind: 'use',
      // They share a cooldown.
      ability: {
        name: STRIDER_KICK.name,
        ids: [...AIMED_SHOT.ids, ...MULTI_SHOT.ids, ...STRIDER_KICK.ids],
        hasOtherNames: true,
      },
      cooldown: { seconds: 8 },
      needs: 104981,
      goal: { good: 0.7, fair: 0.5 },
      advice:
        'It also makes you faster, which helps you to get away from the boss. It shares its cooldown with Aimed Shot.',
    },
    {
      kind: 'use',
      ability: IMMOLATION_TRAP,
      cooldown: { seconds: 30, talents: [{ node: 110860, seconds: [-6, -12] }] },
      isMelee: true,
      goal: { good: 0.7, fair: 0.5 },
      advice:
        'It does a lot of damage for your time. Lay it at the feet of the boss whenever it is ready.',
    },
    {
      kind: 'uptime',
      aura: LACERATE,
      on: 'enemy',
      needs: 104984,
      isMelee: true,
      goal: { good: 0.7, fair: 0.5 },
      advice: 'Mongoose Bite leaves this wound. Use it often enough to keep it there.',
    },
    KEEP_SERPENT_STING,
    USE_RAPID_FIRE,
    KEEP_HUNTERS_MARK,
    { ...ATTACKING, isMelee: true, isInfo: true },
    { ...SHOOTING, isInfo: true },
    LOST_MANA,
  ],
};

export const HUNTER_SPECS: readonly Spec[] = [BEAST_MASTERY, MARKSMANSHIP, SURVIVAL];
