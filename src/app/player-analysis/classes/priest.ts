import type { Ability, Check } from '../check';
import { CASTING, HEALING, LOST_MANA, STOPPED_CASTS } from '../common-checks';
import type { Spec } from '../spec';

const DEVOURING_PLAGUE: Ability = {
  name: 'Devouring Plague',
  ids: [2944, 19276, 19277, 19278, 19279, 19280],
};
const INNER_FOCUS: Ability = { name: 'Inner Focus', ids: [14751] };
const MIND_BLAST: Ability = {
  name: 'Mind Blast',
  ids: [8092, 8102, 8103, 8104, 8105, 8106, 10945, 10946, 10947],
};
/** Each rank has several IDs, and it depends on the target which of them the log has. */
const PENANCE: Ability = {
  name: 'Penance',
  ids: [
    ...[402174, 402284, 402289, 1240720, 1240721, 1240723, 1240724, 1240727, 1240730],
    ...[1316991, 1316993, 1316995],
  ],
};
const POWER_INFUSION: Ability = { name: 'Power Infusion', ids: [10060] };
const PRAYER_OF_MENDING: Ability = {
  name: 'Prayer of Mending',
  ids: [401859, 401863, 1240826, 1240827],
};
const RENEW: Ability = {
  name: 'Renew',
  ids: [139, 6074, 6075, 6076, 6077, 6078, 10927, 10928, 10929, 25315],
};
const SHADOWFORM: Ability = { name: 'Shadowform', ids: [15473] };
const SHADOW_WEAVING: Ability = { name: 'Shadow Weaving', ids: [15258] };
const SHADOW_WORD_DEATH: Ability = {
  name: 'Shadow Word: Death',
  ids: [401955, 1309595, 1309633, 1309635, 1309636],
};
const SHADOW_WORD_PAIN: Ability = {
  name: 'Shadow Word: Pain',
  ids: [589, 594, 970, 992, 2767, 10892, 10893, 10894],
};
const VAMPIRIC_EMBRACE: Ability = { name: 'Vampiric Embrace', ids: [15286] };

const USE_INNER_FOCUS: Check = {
  kind: 'use',
  ability: INNER_FOCUS,
  cooldown: { seconds: 180 },
  needs: 105844,
  goal: { good: 0.6, fair: 0.3 },
  advice:
    'Your next spell costs no mana. Use it early and for an expensive one, so that you can use it again.',
};
const USE_PRAYER_OF_MENDING: Check = {
  kind: 'use',
  ability: PRAYER_OF_MENDING,
  cooldown: { seconds: 10 },
  needs: 105851,
  goal: { good: 0.6, fair: 0.4 },
  advice:
    'It jumps to another player each time that it heals somebody. Use it whenever it is ready.',
};

const DISCIPLINE: Spec = {
  playerClass: 'Priest',
  tree: 'Discipline',
  role: 'healer',
  isMelee: false,
  checks: [
    {
      kind: 'use',
      ability: PENANCE,
      cooldown: { seconds: 12 },
      needs: 105834,
      goal: { good: 0.6, fair: 0.4 },
      advice:
        'It heals a lot in 2 seconds. Use it whenever it is ready and somebody has lost health.',
    },
    {
      kind: 'use',
      ability: POWER_INFUSION,
      cooldown: { seconds: 180 },
      needs: 105836,
      goal: { good: 0.6, fair: 0.3 },
      advice:
        'Agree on who gets it, and cast it early in the fight. Best is somebody who uses strong cooldowns at the same time.',
    },
    USE_INNER_FOCUS,
    USE_PRAYER_OF_MENDING,
    {
      kind: 'uptime',
      aura: RENEW,
      on: 'raid',
      isInfo: true,
      advice:
        'It also heals while you do something else. It is good for players with steady damage.',
    },
    ...HEALING,
  ],
};

const HOLY: Spec = {
  playerClass: 'Priest',
  tree: 'Holy',
  role: 'healer',
  isMelee: false,
  checks: [
    USE_PRAYER_OF_MENDING,
    {
      kind: 'uptime',
      aura: RENEW,
      on: 'raid',
      goal: { good: 0.7, fair: 0.5 },
      advice: 'It also heals while you do something else. Keep it at least on the tank.',
    },
    USE_INNER_FOCUS,
    ...HEALING,
  ],
};

const SHADOW: Spec = {
  playerClass: 'Priest',
  tree: 'Shadow',
  role: 'damage',
  isMelee: false,
  checks: [
    CASTING,
    {
      kind: 'uptime',
      aura: SHADOW_WORD_PAIN,
      on: 'enemy',
      goal: { good: 0.85, fair: 0.7 },
      advice: 'It does all of its damage over time. Renew it as soon as it ends.',
    },
    {
      kind: 'use',
      ability: MIND_BLAST,
      // With the time of its cast.
      cooldown: {
        seconds: 9.5,
        talents: [{ node: 105831, seconds: [-0.5, -1, -1.5, -2, -2.5] }],
      },
      goal: { good: 0.7, fair: 0.5 },
      advice:
        'It is your strongest spell. Use it whenever it is ready, but not in the middle of a Mind Flay.',
    },
    {
      kind: 'uptime',
      aura: DEVOURING_PLAGUE,
      on: 'enemy',
      goal: { good: 0.85, fair: 0.65 },
      advice: 'It lasts just as long as its cooldown. Cast it again as soon as it is ready.',
    },
    {
      kind: 'use',
      ability: SHADOW_WORD_DEATH,
      cooldown: { seconds: 18 },
      goal: { good: 0.7, fair: 0.5 },
      advice:
        'It hurts you too if the target survives. Use it whenever it is ready and your health allows it.',
    },
    {
      kind: 'uptime',
      aura: SHADOW_WEAVING,
      on: 'enemy',
      stacks: 5,
      needs: 105821,
      goal: { good: 0.85, fair: 0.65 },
      advice:
        'With five stacks, the target takes more damage from your shadow spells. Never stop for 15 seconds.',
    },
    {
      kind: 'uptime',
      aura: SHADOWFORM,
      on: 'player',
      needs: 105817,
      isOptional: true,
      goal: { good: 0.95, fair: 0.85 },
      advice: 'It makes all your shadow spells stronger. After a heal, change back at once.',
    },
    STOPPED_CASTS,
    USE_INNER_FOCUS,
    {
      kind: 'uptime',
      aura: VAMPIRIC_EMBRACE,
      on: 'enemy',
      needs: 105820,
      isInfo: true,
      advice: 'It heals your group. Cast it in fights where your group loses health.',
    },
    LOST_MANA,
  ],
};

export const PRIEST_SPECS: readonly Spec[] = [DISCIPLINE, HOLY, SHADOW];
