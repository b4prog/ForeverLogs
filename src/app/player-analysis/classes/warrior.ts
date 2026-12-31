import type { Ability, Check } from '../check';
import { ATTACKING } from '../common-checks';
import type { Spec } from '../spec';

const BATTLE_SHOUT: Ability = {
  name: 'Battle Shout',
  ids: [6673, 5242, 6192, 11549, 11550, 11551, 25289],
};
const BERSERKER_RAGE: Ability = { name: 'Berserker Rage', ids: [18499] };
const BLOODRAGE: Ability = { name: 'Bloodrage', ids: [2687] };
const BLOODTHIRST: Ability = { name: 'Bloodthirst', ids: [23881, 23892, 23893, 23894] };
const DEATH_WISH: Ability = { name: 'Death Wish', ids: [12328] };
/** With Demoralizing Roar, which does the same. */
const DEMORALIZING_SHOUT: Ability = {
  name: 'Demoralizing Shout',
  hasOtherNames: true,
  ids: [...[99, 1735, 9490, 9747, 9898], ...[1160, 6190, 11554, 11555, 11556]],
};
const LAST_STAND: Ability = { name: 'Last Stand', ids: [12975] };
const MORTAL_STRIKE: Ability = { name: 'Mortal Strike', ids: [12294, 21551, 21552, 21553] };
const RECKLESS_SWINGS: Ability = { name: 'Reckless Swings', ids: [1329555] };
const REND: Ability = { name: 'Rend', ids: [772, 6546, 6547, 6548, 11572, 11573, 11574] };
const REVENGE: Ability = { name: 'Revenge', ids: [6572, 6574, 7379, 11600, 11601, 25288] };
const SHIELD_BLOCK: Ability = { name: 'Shield Block', ids: [2565] };
const SHIELD_SLAM: Ability = { name: 'Shield Slam', ids: [23922, 23923, 23924, 23925] };
const SHIELD_WALL: Ability = { name: 'Shield Wall', ids: [871] };
const SLAM: Ability = { name: 'Slam', ids: [1464, 8820, 11604, 11605] };
const SPEARING_STRIKE: Ability = { name: 'Spearing Strike', ids: [1310222] };
/** With Defensive Stance and Berserker Stance. */
const STANCES: Ability = { name: 'Battle Stance', hasOtherNames: true, ids: [2457, 71, 2458] };
const SUNDER_ARMOR: Ability = { name: 'Sunder Armor', ids: [7386, 7405, 8380, 11596, 11597] };
const SWEEPING_STRIKES: Ability = { name: 'Sweeping Strikes', ids: [12292] };
const THUNDER_CLAP: Ability = {
  name: 'Thunder Clap',
  ids: [6343, 8198, 8204, 8205, 11580, 11581],
};
const WHIRLWIND: Ability = { name: 'Whirlwind', ids: [1680] };

const KEEP_BATTLE_SHOUT: Check = {
  kind: 'uptime',
  aura: BATTLE_SHOUT,
  on: 'player',
  advice: 'It is worth a lot of attack power for your whole group. Shout again before it runs out.',
};
const USE_RECKLESS_SWINGS: Check = {
  kind: 'use',
  ability: RECKLESS_SWINGS,
  cooldown: { seconds: 15 },
  needs: 113636,
  goal: { good: 0.7, fair: 0.5 },
  advice: 'Your next hits give more rage. Use it whenever it is ready, but not with a full bar.',
};
const USE_DEATH_WISH: Check = {
  kind: 'use',
  ability: DEATH_WISH,
  cooldown: { seconds: 180 },
  needs: 105927,
  advice:
    'It makes all your attacks stronger. Use it right after the pull if the fight is long enough to use it again.',
};
const USE_BLOODRAGE: Check = {
  kind: 'use',
  ability: BLOODRAGE,
  cooldown: { seconds: 60 },
  goal: { good: 0.6, fair: 0.3 },
  advice: 'This rage costs only a little health and no time. Use it whenever you have room for it.',
};
const LOST_RAGE: Check = {
  kind: 'loss',
  resource: 'rage',
  change: { of: 'stance', auras: STANCES },
  goal: { good: 0.1, fair: 0.2 },
  advice:
    'A full bar has no room for the rage of your hits, and a change of stance keeps only a little. Spend it first, such as on Heroic Strike.',
};
/** One of the raid is enough. */
const SHOW_SUNDER_ARMOR: Check = {
  kind: 'uptime',
  aura: SUNDER_ARMOR,
  on: 'enemy',
  stacks: 5,
  isShared: true,
  isInfo: true,
  advice:
    'With five stacks, everybody with a weapon hurts the enemy more. Agree on who keeps them up.',
};

const ARMS: Spec = {
  playerClass: 'Warrior',
  tree: 'Arms',
  role: 'damage',
  isMelee: true,
  isFromGuides: true,
  checks: [
    ATTACKING,
    {
      kind: 'use',
      ability: SLAM,
      // With the time of its cast.
      cooldown: { seconds: 16.5, talents: [{ node: 110858, seconds: [-2.75, -5.5] }] },
      goal: { good: 0.7, fair: 0.5 },
      advice:
        'Use it before your other attacks. Without Improved Slam, begin it right after a swing, because it delays the next one.',
    },
    {
      kind: 'use',
      ability: MORTAL_STRIKE,
      cooldown: { seconds: 6 },
      needs: 105941,
      goal: { good: 0.75, fair: 0.55 },
      advice: 'Use it whenever it is ready and Slam is not. Keep enough rage for it.',
    },
    {
      kind: 'uptime',
      aura: REND,
      on: 'enemy',
      goal: { good: 0.8, fair: 0.6 },
      advice:
        'It does a lot of damage for its rage, but only if it stays there. Renew it as soon as it ends.',
    },
    {
      kind: 'use',
      ability: SPEARING_STRIKE,
      cooldown: { seconds: 15 },
      needs: 105949,
      goal: { good: 0.7, fair: 0.5 },
      advice: 'It also gives you rage. Use it when it is ready, unless your bar is already full.',
    },
    USE_RECKLESS_SWINGS,
    KEEP_BATTLE_SHOUT,
    LOST_RAGE,
    USE_DEATH_WISH,
    USE_BLOODRAGE,
    {
      kind: 'use',
      ability: SWEEPING_STRIKES,
      cooldown: { seconds: 30 },
      needs: 105945,
      isInfo: true,
      advice:
        'It only helps if a second enemy stands next to the first one. Use it with Whirlwind then.',
    },
    SHOW_SUNDER_ARMOR,
  ],
};

const FURY: Spec = {
  playerClass: 'Warrior',
  tree: 'Fury',
  role: 'damage',
  isMelee: true,
  checks: [
    ATTACKING,
    {
      kind: 'use',
      ability: WHIRLWIND,
      cooldown: { seconds: 10, talents: [{ node: 105977, seconds: [-1, -2] }] },
      goal: { good: 0.75, fair: 0.55 },
      advice:
        'It hits with both weapons. Use it before your other attacks, also against a single enemy.',
    },
    {
      kind: 'use',
      ability: BLOODTHIRST,
      cooldown: { seconds: 6 },
      needs: 105930,
      goal: { good: 0.7, fair: 0.5 },
      advice: 'Use it whenever it is ready and Whirlwind is not. Keep enough rage for it.',
    },
    USE_RECKLESS_SWINGS,
    KEEP_BATTLE_SHOUT,
    LOST_RAGE,
    USE_DEATH_WISH,
    {
      kind: 'use',
      ability: BERSERKER_RAGE,
      cooldown: { seconds: 30 },
      needs: 105978,
      goal: { good: 0.6, fair: 0.3 },
      advice: 'With your talent, it gives you rage. Use it whenever you have room for it.',
    },
    USE_BLOODRAGE,
    SHOW_SUNDER_ARMOR,
  ],
};

const PROTECTION: Spec = {
  playerClass: 'Warrior',
  tree: 'Protection',
  role: 'tank',
  isMelee: true,
  checks: [
    {
      kind: 'use',
      ability: SHIELD_BLOCK,
      cooldown: { seconds: 5 },
      whileAttacked: true,
      advice:
        'It keeps you from taking crushing blows, and it does not cost you any time. Use it whenever it is ready.',
    },
    {
      kind: 'use',
      ability: SHIELD_SLAM,
      cooldown: { seconds: 6 },
      needs: 105959,
      goal: { good: 0.7, fair: 0.5 },
      advice:
        'It is your strongest attack, for damage and for threat. Use it whenever it is ready.',
    },
    {
      kind: 'use',
      ability: REVENGE,
      cooldown: { seconds: 5 },
      whileAttacked: true,
      goal: { good: 0.6, fair: 0.4 },
      advice:
        'It gives a lot of threat for very little rage. It is ready after you block, dodge or parry, so nearly always.',
    },
    {
      kind: 'uptime',
      aura: SUNDER_ARMOR,
      on: 'enemy',
      stacks: 5,
      isShared: true,
      goal: { good: 0.8, fair: 0.6 },
      advice: 'With five stacks, everybody with a weapon hurts the enemy more. Renew them in time.',
    },
    {
      kind: 'uptime',
      aura: THUNDER_CLAP,
      on: 'enemy',
      isShared: true,
      goal: { good: 0.8, fair: 0.6 },
      advice: 'Enemies that attack more slowly hurt you less. Use it again before it runs out.',
    },
    {
      kind: 'uptime',
      aura: DEMORALIZING_SHOUT,
      on: 'enemy',
      isShared: true,
      goal: { good: 0.8, fair: 0.5 },
      advice:
        'It makes the attacks of all enemies around you weaker. Shout again before it runs out.',
    },
    KEEP_BATTLE_SHOUT,
    ATTACKING,
    // Each hit that a tank takes gives rage too.
    { ...LOST_RAGE, goal: { good: 0.25, fair: 0.4 } },
    {
      kind: 'use',
      ability: LAST_STAND,
      cooldown: { seconds: 180 },
      needs: 105970,
      isInfo: true,
      advice:
        'Agree with your healers on when you use it, and do not keep it for later if you are about to die.',
    },
    {
      kind: 'use',
      ability: SHIELD_WALL,
      cooldown: { seconds: 900, talents: [{ node: 105964, seconds: [-330, -660] }] },
      isInfo: true,
      advice: 'Plan it for the attack that hurts you most. Afterwards it is too late.',
    },
  ],
};

export const WARRIOR_SPECS: readonly Spec[] = [ARMS, FURY, PROTECTION];
