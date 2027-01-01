import type { Ability, Check, Duration } from '../check';
import { ATTACKING, HEALING, LOST_MANA } from '../common-checks';
import type { Spec } from '../spec';

const CONSECRATION: Ability = {
  name: 'Consecration',
  ids: [26573, 20116, 20922, 20923, 20924],
};
const DIVINE_FAVOR: Ability = { name: 'Divine Favor', ids: [20216] };
/** The seal that Unsealed Wrath has stored. */
const ECHO_OF_COMMAND: Ability = { name: 'Echo of Command', ids: [1311703] };
const HAMMER_OF_WRATH: Ability = { name: 'Hammer of Wrath', ids: [24275, 24274, 24239] };
const HOLY_LIGHT: Ability = {
  name: 'Holy Light',
  ids: [635, 639, 647, 1026, 1042, 3472, 10328, 10329, 25292],
};
const HOLY_SHIELD: Ability = { name: 'Holy Shield', ids: [20925, 20927, 20928, 1239570] };
const HOLY_SHOCK: Ability = {
  name: 'Holy Shock',
  ids: [20473, 20929, 20930, 25902, 25903, 25911, 25912, 25913, 25914],
};
const HOLY_STRIKE: Ability = {
  name: 'Holy Strike',
  ids: [679, 678, 1866, 680, 2495, 5569, 10332, 10333],
};
const INFUSION_OF_LIGHT: Ability = { name: 'Infusion of Light', ids: [437063] };
const JUDGEMENT: Ability = { name: 'Judgement', ids: [20271] };
const JUDGEMENT_OF_THE_CRUSADER: Ability = {
  name: 'Judgement of the Crusader',
  ids: [20188, 20300, 20301, 20302, 20303],
};
/** What stays on the target after the judgement of a seal: Light, Wisdom or the Crusader. */
const JUDGEMENTS: Ability = {
  name: 'Judgement',
  hasOtherNames: true,
  ids: [
    ...[20185, 20344, 20345, 20346],
    ...[20186, 20354, 20355],
    ...JUDGEMENT_OF_THE_CRUSADER.ids,
  ],
};
const LAY_ON_HANDS: Ability = { name: 'Lay on Hands', ids: [633, 2800, 10310] };
const LIGHTS_VIGIL: Ability = { name: "Light's Vigil", ids: [1310911, 1311590, 1311595] };
const RIGHTEOUS_FURY: Ability = { name: 'Righteous Fury', ids: [25780] };
const SEAL_OF_FURY: Ability = {
  name: 'Seal of Fury',
  ids: [1311649, 1311656, 20163, 20419, 20421, 20422, 20423],
};
const SEAL_OF_RIGHTEOUSNESS: Ability = {
  name: 'Seal of Righteousness',
  ids: [20154, 21084, 20287, 20288, 20289, 20290, 20291, 20292, 20293],
};
/** All those that a paladin attacks with. */
const SEALS: Ability = {
  name: 'Seal of Command',
  hasOtherNames: true,
  ids: [
    ...[21082, 20162, 20305, 20306, 20307, 20308],
    ...SEAL_OF_RIGHTEOUSNESS.ids,
    ...[20375, 20915, 20918, 20919, 20920],
  ],
};
const SWIFT_JUDGEMENT: Ability = { name: 'Swift Judgement', ids: [1310994] };
const TEMPLARS_BULWARK: Ability = { name: "Templar's Bulwark", ids: [1311015] };

const JUDGEMENT_COOLDOWN: Duration = {
  seconds: 10,
  talents: [{ node: 105705, seconds: [-1, -2] }],
};
const USE_HOLY_STRIKE: Check = {
  kind: 'use',
  ability: HOLY_STRIKE,
  cooldown: { seconds: 10, talents: [{ node: 110875, seconds: [-4] }] },
  goal: { good: 0.75, fair: 0.55 },
  advice: 'It is a strong attack for little mana. Use it whenever it is ready.',
};
const USE_HAMMER_OF_WRATH: Check = {
  kind: 'use',
  ability: HAMMER_OF_WRATH,
  cooldown: { seconds: 7 },
  below: 0.2,
  goal: { good: 0.6, fair: 0.3 },
  advice:
    'It only works when the boss is below 20% of its health, but then it is one of your best attacks.',
};
const SHOW_LAY_ON_HANDS: Check = {
  kind: 'use',
  ability: LAY_ON_HANDS,
  cooldown: { seconds: 1200 },
  isInfo: true,
  advice:
    'It heals a player completely. Keep it for somebody who would die without it, such as the tank.',
};

const HOLY: Spec = {
  playerClass: 'Paladin',
  tree: 'Holy',
  role: 'healer',
  isMelee: false,
  checks: [
    {
      kind: 'use',
      ability: HOLY_SHOCK,
      cooldown: { seconds: 10 },
      needs: 105323,
      goal: { good: 0.6, fair: 0.4 },
      advice:
        "It heals at once, also while you move. On a player with Light's Vigil, it has no cooldown at all.",
    },
    {
      kind: 'use',
      ability: LIGHTS_VIGIL,
      // With the time of its cast.
      cooldown: { seconds: 7.5 },
      needs: 105320,
      isInfo: true,
      advice:
        'It is your only way to heal a whole group. Follow it up with Holy Shock on the same player.',
    },
    {
      kind: 'uptime',
      aura: JUDGEMENTS,
      on: 'enemy',
      isShared: true,
      goal: { good: 0.8, fair: 0.5 },
      advice:
        'The judgement helps everybody who attacks the target. Agree on who keeps which one there.',
    },
    {
      kind: 'use',
      ability: DIVINE_FAVOR,
      cooldown: { seconds: 120 },
      needs: 105325,
      goal: { good: 0.6, fair: 0.3 },
      advice:
        'Your next heal is a critical one. Use it often, and not only when somebody is about to die.',
    },
    {
      kind: 'proc',
      aura: INFUSION_OF_LIGHT,
      usedBy: HOLY_LIGHT,
      isKept: true,
      needs: 110873,
      isInfo: true,
      advice:
        'For 15 seconds, it makes your Holy Light faster. If somebody lost a lot of health, this is the moment for it.',
    },
    SHOW_LAY_ON_HANDS,
    ...HEALING,
  ],
};

const PROTECTION: Spec = {
  playerClass: 'Paladin',
  tree: 'Protection',
  role: 'tank',
  isMelee: true,
  checks: [
    {
      kind: 'use',
      ability: HOLY_SHIELD,
      cooldown: { seconds: 10 },
      needs: 105628,
      whileAttacked: true,
      advice: 'You block more, and each block hurts the attacker. Use it whenever it is ready.',
    },
    USE_HOLY_STRIKE,
    {
      kind: 'use',
      ability: JUDGEMENT,
      cooldown: JUDGEMENT_COOLDOWN,
      advice:
        'It costs no time, and it gives a lot of threat with Seal of Fury. Use it whenever it is ready.',
    },
    {
      kind: 'uptime',
      aura: SEAL_OF_FURY,
      on: 'player',
      advice: 'It is the seal for threat. Renew it before its 30 seconds are over.',
    },
    {
      kind: 'use',
      ability: CONSECRATION,
      cooldown: { seconds: 8 },
      goal: { good: 0.7, fair: 0.5 },
      advice:
        'It hits all enemies around you. If you run out of mana, use a lower rank against a single one.',
    },
    {
      kind: 'uptime',
      aura: RIGHTEOUS_FURY,
      on: 'player',
      goal: { good: 0.95, fair: 0.8 },
      advice: 'Without it, you have far too little threat. Cast it again after a death.',
    },
    {
      kind: 'use',
      ability: SWIFT_JUDGEMENT,
      cooldown: { seconds: 60 },
      needs: 110878,
      advice: 'It is a second judgement each minute, and it costs no time either.',
    },
    ATTACKING,
    { ...USE_HAMMER_OF_WRATH, goal: { good: 0.5, fair: 0.2 } },
    {
      kind: 'use',
      ability: TEMPLARS_BULWARK,
      cooldown: { seconds: 300, talents: [{ node: 105632, seconds: [-30, -60] }] },
      needs: 105625,
      isInfo: true,
      advice:
        'It absorbs as much damage as you have health. Plan it for the attack that hurts you most.',
    },
    SHOW_LAY_ON_HANDS,
    LOST_MANA,
  ],
};

const RETRIBUTION: Spec = {
  playerClass: 'Paladin',
  tree: 'Retribution',
  role: 'damage',
  isMelee: true,
  checks: [
    ATTACKING,
    {
      kind: 'use',
      ability: JUDGEMENT,
      cooldown: JUDGEMENT_COOLDOWN,
      advice: 'It costs no time, and your seal stays. Use it whenever it is ready.',
    },
    USE_HOLY_STRIKE,
    {
      kind: 'uptime',
      aura: SEALS,
      on: 'player',
      advice:
        'Your swings are much weaker without a seal. Renew it before its 30 seconds are over.',
    },
    {
      kind: 'timing',
      ability: SEAL_OF_RIGHTEOUSNESS,
      when: [{ kind: 'buff', aura: ECHO_OF_COMMAND, stacks: 3 }],
      needs: 105692,
      isInfo: true,
      advice:
        'Unsealed Wrath stores your seal up to three times. Change to another seal for one swing when it is full, and then back.',
    },
    USE_HAMMER_OF_WRATH,
    {
      kind: 'uptime',
      aura: JUDGEMENT_OF_THE_CRUSADER,
      on: 'enemy',
      isShared: true,
      advice:
        'It makes all your holy damage stronger. Judge it first, and your swings then keep it there.',
    },
    LOST_MANA,
  ],
};

export const PALADIN_SPECS: readonly Spec[] = [HOLY, PROTECTION, RETRIBUTION];
