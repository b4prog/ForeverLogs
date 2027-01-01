import { MAGIC } from '../../combat-log/school';
import { MAGE } from '../../combat-log/testing/invented-log';
import type { Defense } from '../../defenses/defense';
import { indexDefenses } from '../../defenses/defenses';
import { inventRaid } from '../../player-analysis/testing/invented-raid';
import { FEIGN_DEATH } from '../find-uses';
import { openSurvival, type PlayerSurvival, type SurvivalRecord } from '../survival-record';

/** A cooldown that the mage uses for themselves. */
export const BARRIER: Defense = {
  key: 'barrier',
  name: 'Barrier of Mist',
  origin: 'Mage',
  scope: 'self',
  activation: 'cooldown',
  effects: [{ kind: 'lessDamage', percent: 50 }],
  casts: [9001],
  auras: [9001],
  isInLogs: true,
};

/** A cooldown that a player can use for anybody. */
export const GUARD: Defense = {
  key: 'guard',
  name: 'Guard of Ash',
  origin: 'Warlock',
  scope: 'ally',
  activation: 'cooldown',
  effects: [{ kind: 'lessDamage', percent: 30 }],
  casts: [9002],
  auras: [9002],
};

/** As `GUARD`, but it only works against magic. */
export const MAGIC_GUARD: Defense = {
  key: 'magic-guard',
  name: 'Guard of Runes',
  origin: 'Warlock',
  scope: 'ally',
  activation: 'cooldown',
  effects: [{ kind: 'lessDamage', percent: 20, schools: MAGIC }],
  casts: [9003],
  auras: [9003],
};

/** Makes an enemy weaker. */
export const WEAKNESS: Defense = {
  key: 'weakness',
  name: 'Curse of Frailty',
  origin: 'Warlock',
  scope: 'attacker',
  activation: 'cooldown',
  effects: [{ kind: 'lessDamage', percent: 10 }],
  casts: [9004],
  auras: [9004],
};

/** A trinket. What the log has for it has neither its name nor the ID of what starts it. */
export const IDOL: Defense = {
  key: 'idol',
  name: 'Idol of Iron',
  spellNames: ['Ironbound'],
  origin: 'item',
  scope: 'self',
  activation: 'proc',
  effects: [{ kind: 'armor', points: 500 }],
  triggers: [9005],
  auras: [9006],
  items: [90_001],
  seconds: 10,
};

export const POTION: Defense = {
  key: 'potion',
  name: 'Potion of Moss',
  origin: 'consumable',
  scope: 'self',
  activation: 'use',
  effects: [{ kind: 'heal', points: 400 }],
  casts: [9007],
  heals: [9007],
};

/** A cooldown for everybody around, whose aura the log never has. */
export const RALLY: Defense = {
  key: 'rally',
  name: 'Rallying Song',
  origin: 'Warlock',
  scope: 'group',
  activation: 'cooldown',
  effects: [{ kind: 'lessDamage', percent: 20 }],
  casts: [9008],
  auras: [9008],
  isHidden: true,
};

/** Something that is there all the time. */
export const STANCE: Defense = {
  key: 'stance',
  name: 'Stance of Stone',
  origin: 'Mage',
  scope: 'self',
  activation: 'standing',
  effects: [{ kind: 'lessDamage', percent: 10 }],
  casts: [9009],
  auras: [9009],
  isDeathproof: true,
};

/** The shield of `shield` and `absorb` in `invented-log.ts`. */
export const SHIELD: Defense = {
  key: 'shield',
  name: 'Power Word: Shield',
  origin: 'Priest',
  scope: 'ally',
  activation: 'rotation',
  effects: [{ kind: 'absorb', points: 300 }],
  casts: [17],
  auras: [17],
};

/** The debuff of `debuff` in `invented-log.ts`. */
export const SUNDER: Defense = {
  key: 'sunder',
  name: 'Sunder Armor',
  origin: 'enemy',
  scope: 'victim',
  activation: 'rotation',
  effects: [{ kind: 'lessArmor', percent: 10, isPerStack: true }],
  auras: [11_597],
};

/** Offers a second life to somebody who is dead. */
export const SECOND_DAWN: Defense = {
  key: 'second-dawn',
  name: 'Second Dawn',
  origin: 'Priest',
  scope: 'ally',
  activation: 'cooldown',
  effects: [{ kind: 'secondLife' }],
  casts: [9010],
};

/** Makes enemies lose interest. The log only tells that the user looks dead. */
export const PLAY_DEAD: Defense = {
  key: 'play-dead',
  name: 'Play Dead',
  origin: 'Hunter',
  scope: 'self',
  activation: 'cooldown',
  effects: [{ kind: 'escape' }],
  casts: [FEIGN_DEATH.id],
  auras: [FEIGN_DEATH.id],
  isHidden: true,
};

/** An invented catalog, so that a corrected ID of the real one never breaks a test. */
export const DEFENSES: readonly Defense[] = [
  ...[BARRIER, GUARD, MAGIC_GUARD, WEAKNESS, IDOL, POTION, RALLY, STANCE, SHIELD, SUNDER],
  ...[SECOND_DAWN, PLAY_DEAD],
];

/** A change to the aura of a defense, such as `APPLIED`. Only a shield and a stack have an amount. */
export function auraOf(
  defense: Pick<Defense, 'name' | 'spellNames' | 'auras'>,
  change: string,
  source: string,
  target: string,
  amount?: number,
): string {
  const [id = 0] = defense.auras ?? [];
  const [name = defense.name] = defense.spellNames ?? [];
  const rest = amount === undefined ? '' : `,${amount.toString()}`;
  return `SPELL_AURA_${change},${source},${target},${id.toString()},"${name}",1,BUFF${rest}`;
}

/** Records an invented try, as `inventRaid` does. The view also finds this catalog with the fight. */
export function recordSurvival(
  ...[events, changes]: Parameters<typeof inventRaid>
): SurvivalRecord {
  return openSurvival(inventRaid(events, changes).fight, indexDefenses(DEFENSES));
}

/** Tells how the mage survives an invented try that has these events. */
export function survive(...events: readonly string[]): PlayerSurvival {
  return recordSurvival(events).findPlayer(MAGE);
}
