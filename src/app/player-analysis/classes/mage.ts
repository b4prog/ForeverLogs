import type { Ability, Check } from '../check';
import { CASTING, LOST_MANA, STOPPED_CASTS } from '../common-checks';
import type { Spec } from '../spec';

/** With the IDs of the missiles, which the log has instead of the channel. */
const ARCANE_MISSILES: Ability = {
  name: 'Arcane Missiles',
  hasOtherNames: true,
  ids: [
    ...[5143, 5144, 5145, 8416, 8417, 10211, 10212, 25345],
    ...[7268, 7269, 7270, 8418, 8419, 10273, 10274, 25346],
  ],
};
const ARCANE_POWER: Ability = { name: 'Arcane Power', ids: [12042] };
const ARCANE_WRATH: Ability = {
  name: 'Arcane Wrath',
  ids: [1326079, 1326080, 1326081, 1326082],
};
const COLD_SNAP: Ability = { name: 'Cold Snap', ids: [12472] };
const COMBUSTION: Ability = { name: 'Combustion', ids: [11129] };
const CONE_OF_COLD: Ability = { name: 'Cone of Cold', ids: [120, 8492, 10159, 10160, 10161] };
const EVOCATION: Ability = { name: 'Evocation', ids: [12051] };
const FINGERS_OF_FROST: Ability = { name: 'Fingers of Frost', ids: [400669, 400670] };
const FIRE_BLAST: Ability = {
  name: 'Fire Blast',
  ids: [2136, 2137, 2138, 8412, 8413, 10197, 10199],
};
const FIRE_VULNERABILITY: Ability = { name: 'Fire Vulnerability', ids: [22959] };
const HEATING_UP: Ability = { name: 'Heating Up', ids: [400625] };
/** The bonus of Ice Barrier to frost damage stays when the barrier breaks. */
const ICE_BARRIER: Ability = {
  name: 'Ice Barrier',
  hasOtherNames: true,
  ids: [1326891, 11426, 13031, 13032, 13033],
};
const ICE_LANCE: Ability = {
  name: 'Ice Lance',
  ids: [400640, 1240044, 1240045, 1240046, 1240047, 1312002],
};
const MISSILE_BARRAGE: Ability = { name: 'Missile Barrage', ids: [400589] };
const PRESENCE_OF_MIND: Ability = { name: 'Presence of Mind', ids: [12043] };
const PYROBLAST: Ability = {
  name: 'Pyroblast',
  ids: [11366, 12505, 12522, 12523, 12524, 12525, 12526, 18809],
};
const WINTERS_CHILL: Ability = { name: "Winter's Chill", ids: [12579] };

const USE_FIRE_BLAST: Check = {
  kind: 'use',
  ability: FIRE_BLAST,
  cooldown: { seconds: 8, talents: [{ node: 105797, seconds: [-1, -2] }] },
  needs: 105786,
  goal: { good: 0.6, fair: 0.45 },
  advice:
    'It has no cast time, and it gives you a stack of Heating Up. Use it whenever it is ready.',
};
const CAST_PYROBLAST: Check = {
  kind: 'timing',
  ability: PYROBLAST,
  when: [
    { kind: 'buff', aura: HEATING_UP, stacks: 3 },
    { kind: 'buff', aura: PRESENCE_OF_MIND },
  ],
  needs: 105786,
  advice:
    'It takes very long without help. Wait for three stacks of Heating Up, or use Presence of Mind.',
};
const SPEND_MISSILE_BARRAGE: Check = {
  kind: 'proc',
  aura: MISSILE_BARRAGE,
  usedBy: ARCANE_MISSILES,
  needs: 105809,
  goal: { good: 0.85, fair: 0.7 },
  advice:
    'Your next Arcane Missiles cost nothing and take half the time. Cast them within 15 seconds, and before you can get it again.',
};
const USE_PRESENCE_OF_MIND: Check = {
  kind: 'use',
  ability: PRESENCE_OF_MIND,
  cooldown: { seconds: 180 },
  needs: 105801,
  advice:
    'Use it for the spell that takes you longest. That is also a good way to cast while you move.',
};
const SHOW_EVOCATION: Check = {
  kind: 'use',
  ability: EVOCATION,
  cooldown: { seconds: 480 },
  isInfo: true,
  advice: 'Use your mana gem and a mana potion first. For this, you need 8 seconds without moving.',
};

const ARCANE: Spec = {
  playerClass: 'Mage',
  tree: 'Arcane',
  role: 'damage',
  isMelee: false,
  checks: [
    CASTING,
    {
      kind: 'use',
      ability: ARCANE_WRATH,
      // With the time of its cast.
      cooldown: { seconds: 9.5 },
      needs: 113627,
      goal: { good: 0.45, fair: 0.3 },
      advice:
        'It is your strongest spell, and it grows with your mana pool. Use it whenever it is ready.',
    },
    USE_FIRE_BLAST,
    SPEND_MISSILE_BARRAGE,
    CAST_PYROBLAST,
    {
      kind: 'use',
      ability: ARCANE_POWER,
      cooldown: { seconds: 180 },
      needs: 105798,
      advice:
        'Your spells do much more damage for 15 seconds. Use it when you do not have to move, and early enough to use it again.',
    },
    USE_PRESENCE_OF_MIND,
    STOPPED_CASTS,
    SHOW_EVOCATION,
    LOST_MANA,
  ],
};

const FIRE: Spec = {
  playerClass: 'Mage',
  tree: 'Fire',
  role: 'damage',
  isMelee: false,
  isFromGuides: true,
  checks: [
    CASTING,
    {
      kind: 'uptime',
      aura: FIRE_VULNERABILITY,
      on: 'enemy',
      stacks: 5,
      needs: 105788,
      advice:
        'Scorch makes the target take more damage from your fire spells. Build five stacks first, and renew them in time.',
    },
    USE_FIRE_BLAST,
    CAST_PYROBLAST,
    {
      kind: 'use',
      ability: COMBUSTION,
      cooldown: { seconds: 180 },
      needs: 105781,
      advice:
        'Your next fire spells are critical hits more and more often. Use it early, so that you can use it again.',
    },
    SPEND_MISSILE_BARRAGE,
    USE_PRESENCE_OF_MIND,
    STOPPED_CASTS,
    SHOW_EVOCATION,
    LOST_MANA,
  ],
};

const FROST: Spec = {
  playerClass: 'Mage',
  tree: 'Frost',
  role: 'damage',
  isMelee: false,
  isFromGuides: true,
  checks: [
    CASTING,
    {
      kind: 'proc',
      aura: FINGERS_OF_FROST,
      usedBy: ICE_LANCE,
      needs: 105764,
      advice: 'Your next spells hit as if the target were frozen. Use Ice Lance within 15 seconds.',
    },
    {
      kind: 'timing',
      ability: ICE_LANCE,
      when: [{ kind: 'buff', aura: FINGERS_OF_FROST }],
      needs: 105764,
      advice: 'It is weak against a target that is not frozen. Wait for Fingers of Frost.',
    },
    {
      kind: 'timing',
      ability: CONE_OF_COLD,
      when: [{ kind: 'target', aura: WINTERS_CHILL, stacks: 5 }],
      needs: 105763,
      advice: "Each stack of Winter's Chill makes it stronger. Wait for five of them.",
    },
    {
      kind: 'uptime',
      aura: ICE_BARRIER,
      on: 'player',
      needs: 105762,
      advice:
        'It also makes your frost spells stronger for a minute. Cast it before the pull and renew it in time.',
    },
    {
      kind: 'use',
      ability: COLD_SNAP,
      cooldown: { seconds: 600 },
      needs: 105766,
      isInfo: true,
      advice: 'It makes your frost spells ready again. Use it right after Cone of Cold.',
    },
    USE_PRESENCE_OF_MIND,
    STOPPED_CASTS,
    SHOW_EVOCATION,
    LOST_MANA,
  ],
};

export const MAGE_SPECS: readonly Spec[] = [ARCANE, FIRE, FROST];
