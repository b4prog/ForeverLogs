import type { Ability, Check, Duration } from '../check';
import { ATTACKING, CASTING, HEALING, LOST_MANA, STOPPED_CASTS } from '../common-checks';
import type { Spec } from '../spec';

const CHAIN_HEAL: Ability = { name: 'Chain Heal', ids: [1064, 10622, 10623] };
const FIRE_NOVA: Ability = {
  name: 'Fire Nova',
  ids: [408341, 408342, 408343, 408344, 408345],
};
const FLAME_SHOCK: Ability = {
  name: 'Flame Shock',
  ids: [8050, 8052, 8053, 10447, 10448, 29228],
};
const LIGHTNING_BOLT: Ability = {
  name: 'Lightning Bolt',
  ids: [403, 529, 548, 915, 943, 6041, 10391, 10392, 15207, 15208],
};
const LIGHTNING_MASTERY: Ability = { name: 'Lightning Mastery', ids: [16166] };
const MAELSTROM_WEAPON: Ability = { name: 'Maelstrom Weapon', ids: [408505] };
const MANA_TIDE_TOTEM: Ability = {
  name: 'Mana Tide Totem',
  ids: [16190, 17354, 17359, 1325256],
};
const NATURES_SWIFTNESS: Ability = { name: "Nature's Swiftness", ids: [16188] };
const RAGE_OF_THE_FARSEER: Ability = { name: 'Rage of the Farseer', ids: [425336] };
const RIPTIDE: Ability = { name: 'Riptide', ids: [408521, 1239242, 1239243] };
const SEARING_TOTEM: Ability = {
  name: 'Searing Totem',
  ids: [3599, 6363, 6364, 6365, 10437, 10438],
};
/** A shaman can only have one of them. */
const FIRE_TOTEMS: Ability = {
  name: 'Magma Totem',
  hasOtherNames: true,
  ids: [...SEARING_TOTEM.ids, ...[8190, 10585, 10586, 10587]],
};
/** They share a cooldown. */
const SHOCKS: Ability = {
  name: 'Earth Shock',
  hasOtherNames: true,
  ids: [
    ...FLAME_SHOCK.ids,
    ...[8056, 8058, 10472, 10473],
    ...[8042, 8044, 8045, 8046, 10412, 10413, 10414],
  ],
};
const STORMSTRIKE: Ability = { name: 'Stormstrike', ids: [17364] };
const WATER_SHIELD: Ability = { name: 'Water Shield', ids: [408510] };

const SHOCK_COOLDOWN: Duration = {
  seconds: 6,
  talents: [{ node: 104767, seconds: [-0.2, -0.4, -0.6, -0.8, -1] }],
};
const KEEP_FLAME_SHOCK: Check = {
  kind: 'uptime',
  aura: FLAME_SHOCK,
  on: 'enemy',
  goal: { good: 0.8, fair: 0.6 },
  advice: 'It does most of its damage over time. Renew it as soon as it ends.',
};
const KEEP_WATER_SHIELD: Check = {
  kind: 'uptime',
  aura: WATER_SHIELD,
  on: 'player',
  needs: 104732,
  goal: { good: 0.7, fair: 0.5 },
  advice:
    'Its globes give you mana when your spells are critical hits. Cast it again when all three are gone.',
};

const ELEMENTAL: Spec = {
  playerClass: 'Shaman',
  tree: 'Elemental',
  role: 'damage',
  isMelee: false,
  checks: [
    CASTING,
    KEEP_FLAME_SHOCK,
    {
      kind: 'use',
      ability: LIGHTNING_MASTERY,
      cooldown: { seconds: 120 },
      needs: 104758,
      advice:
        'Your lightning spells are much faster for 15 seconds. Use it when you do not have to move, and early enough to use it again.',
    },
    {
      kind: 'use',
      ability: SEARING_TOTEM,
      // It has no cooldown, but it stands for this long.
      cooldown: { seconds: 55 },
      goal: { good: 0.7, fair: 0.4 },
      advice:
        'It attacks for 55 seconds on its own. Set a new one when it is gone, or when the boss moved away.',
    },
    STOPPED_CASTS,
    KEEP_WATER_SHIELD,
    LOST_MANA,
  ],
};

const ENHANCEMENT: Spec = {
  playerClass: 'Shaman',
  tree: 'Enhancement',
  role: 'damage',
  isMelee: true,
  checks: [
    ATTACKING,
    {
      kind: 'use',
      ability: STORMSTRIKE,
      cooldown: { seconds: 8 },
      needs: 104743,
      advice:
        'It is your best attack, and it makes your next lightning spell stronger. Use it whenever it is ready.',
    },
    {
      kind: 'timing',
      ability: LIGHTNING_BOLT,
      when: [{ kind: 'buff', aura: MAELSTROM_WEAPON, stacks: 5 }],
      needs: 104741,
      advice:
        'With five stacks of Maelstrom Weapon, it costs no time and no mana. With fewer, the cast keeps you from attacking.',
    },
    KEEP_FLAME_SHOCK,
    {
      kind: 'use',
      ability: SHOCKS,
      cooldown: SHOCK_COOLDOWN,
      goal: { good: 0.7, fair: 0.5 },
      advice: 'While Flame Shock is on the target, use Earth Shock. All shocks share a cooldown.',
    },
    {
      kind: 'use',
      ability: FIRE_TOTEMS,
      // They have no cooldown, but Searing Totem stands for this long.
      cooldown: { seconds: 55 },
      goal: { good: 0.7, fair: 0.4 },
      advice:
        'A fire totem attacks on its own. Set Magma Totem next to the boss, or Searing Totem if you have to move a lot, and renew it in time.',
    },
    {
      kind: 'use',
      ability: FIRE_NOVA,
      cooldown: { seconds: 10, talents: [{ node: 104764, seconds: [-2, -4] }] },
      isInfo: true,
      advice:
        'It strikes from your fire totem, so the totem has to stand next to the enemies. It is best against several of them.',
    },
    {
      kind: 'use',
      ability: RAGE_OF_THE_FARSEER,
      cooldown: { seconds: 180 },
      needs: 104740,
      advice:
        'You attack faster for 25 seconds. Use it right after the pull, so that you can use it again.',
    },
    LOST_MANA,
  ],
};

const RESTORATION: Spec = {
  playerClass: 'Shaman',
  tree: 'Restoration',
  role: 'healer',
  isMelee: false,
  checks: [
    {
      kind: 'use',
      ability: RIPTIDE,
      cooldown: { seconds: 8 },
      needs: 104724,
      goal: { good: 0.6, fair: 0.4 },
      advice: 'It heals over time, and it makes your next Chain Heal on this player much stronger.',
    },
    {
      kind: 'timing',
      ability: CHAIN_HEAL,
      when: [{ kind: 'target', aura: RIPTIDE }],
      needs: 104724,
      goal: { good: 0.5, fair: 0.3 },
      advice:
        'It heals half as much more if its first target has your Riptide. Begin with that player.',
    },
    KEEP_WATER_SHIELD,
    {
      kind: 'use',
      ability: MANA_TIDE_TOTEM,
      cooldown: { seconds: 300 },
      needs: 104728,
      goal: { good: 0.6, fair: 0.3 },
      advice:
        'It gives mana to your whole group. Set it as soon as nobody would waste it, at about 80% mana.',
    },
    {
      kind: 'use',
      ability: NATURES_SWIFTNESS,
      cooldown: { seconds: 180 },
      needs: 104726,
      isInfo: true,
      advice:
        'Together with Healing Wave, it saves a player who is about to die. A macro makes this one key.',
    },
    ...HEALING,
  ],
};

export const SHAMAN_SPECS: readonly Spec[] = [ELEMENTAL, ENHANCEMENT, RESTORATION];
