import type { MissType } from '../combat-log/log-event';
import { FIRE, FROST, MAGIC, PHYSICAL } from '../combat-log/school';
import type { DefenseEffect, EffectKind } from '../defenses/defense';
import { type Attack, findBestFit, findFit } from './find-fit';

const NEVER_AVOIDED: ReadonlySet<MissType> = new Set();

const BLOW: Attack = { kind: 'blow', school: PHYSICAL };
const SHOT: Attack = { kind: 'shot', school: PHYSICAL };
const STRIKE: Attack = { kind: 'spell', school: PHYSICAL };
const BLEED: Attack = { kind: 'tick', school: PHYSICAL };
const FIREBALL: Attack = {
  kind: 'spell',
  school: FIRE,
  spell: { id: 133, name: 'Fireball', school: FIRE },
};
const FALL: Attack = { kind: 'environment', school: PHYSICAL };
const SHARED: Attack = { kind: 'shared', school: PHYSICAL };

describe('findFit', () => {
  /** How well each kind of attack is covered: a blow, a shot, a strike, a bleed, a fireball and a fall. */
  function check(effect: DefenseEffect, avoided = NEVER_AVOIDED) {
    return [BLOW, SHOT, STRIKE, BLEED, FIREBALL, FALL].map((attack) =>
      findFit(effect, attack, avoided),
    );
  }

  it('looks at the school of the damage', () => {
    expect(check({ kind: 'lessDamage' })).toEqual(['yes', 'yes', 'yes', 'yes', 'yes', 'unsure']);
    expect(check({ kind: 'lessDamage', schools: PHYSICAL })).toEqual([
      ...['yes', 'yes', 'yes', 'yes', 'no', 'unsure'],
    ]);
    expect(check({ kind: 'absorb', schools: MAGIC })).toEqual([
      'no',
      'no',
      'no',
      'no',
      'yes',
      'no',
    ]);
  });

  it('knows that armor does nothing against magic, a bleed or a fall', () => {
    expect(check({ kind: 'armor' })).toEqual(['yes', 'yes', 'yes', 'no', 'no', 'no']);
    expect(findFit({ kind: 'armor' }, { ...BLOW, kind: 'reflected' }, NEVER_AVOIDED)).toBe(
      'unsure',
    );
  });

  it('only knows from the fight whether a special attack can be dodged, parried or blocked', () => {
    expect(check({ kind: 'dodge' })).toEqual(['yes', 'unsure', 'unsure', 'no', 'no', 'no']);
    expect(check({ kind: 'parry' })).toEqual(['yes', 'no', 'unsure', 'no', 'no', 'no']);
    expect(check({ kind: 'block' })).toEqual(['yes', 'yes', 'unsure', 'no', 'no', 'no']);
    expect(check({ kind: 'dodge' }, new Set(['DODGE']))[2]).toBe('yes');
    expect(check({ kind: 'parry' }, new Set(['DODGE']))[2]).toBe('unsure');
  });

  it('only takes resistance against its own schools of magic', () => {
    expect(check({ kind: 'resistance' })).toEqual(['no', 'no', 'no', 'no', 'yes', 'no']);
    expect(check({ kind: 'resistance', schools: FROST })[4]).toBe('no');
  });

  it('is only sure of an immunity if it stopped the attack', () => {
    const immunity: DefenseEffect = { kind: 'immunity', schools: PHYSICAL };
    expect(findFit(immunity, BLOW, NEVER_AVOIDED)).toBe('unsure');
    expect(findFit(immunity, { ...BLOW, avoidedBy: 'IMMUNE' }, NEVER_AVOIDED)).toBe('yes');
    expect(findFit(immunity, FIREBALL, NEVER_AVOIDED)).toBe('no');
    // Against a school of its own and another one, it does not help.
    const mixed: Attack = { kind: 'spell', school: PHYSICAL | FIRE };
    expect(findFit(immunity, mixed, NEVER_AVOIDED)).toBe('no');
  });

  it('respects what only works against shots or against some spells', () => {
    expect(check({ kind: 'lessDamage', isRanged: true })).toEqual([
      ...['no', 'yes', 'no', 'no', 'no', 'no'],
    ]);
    expect(check({ kind: 'lessDamage', spells: [133] })).toEqual([
      ...['no', 'no', 'no', 'no', 'yes', 'no'],
    ]);
  });

  it('blocks and reflects spells only if the log shows that it can', () => {
    expect(findFit({ kind: 'spellBlock' }, FIREBALL, NEVER_AVOIDED)).toBe('unsure');
    expect(findFit({ kind: 'spellBlock' }, FIREBALL, new Set(['BLOCK']))).toBe('yes');
    expect(findFit({ kind: 'spellBlock' }, STRIKE, new Set(['BLOCK']))).toBe('no');
    expect(findFit({ kind: 'reflect' }, FIREBALL, NEVER_AVOIDED)).toBe('unsure');
    expect(findFit({ kind: 'reflect' }, BLOW, NEVER_AVOIDED)).toBe('no');
  });

  it('is not sure about a part of a hit on somebody else', () => {
    expect(findFit({ kind: 'lessDamage' }, SHARED, NEVER_AVOIDED)).toBe('unsure');
    expect(findFit({ kind: 'maxHealth' }, SHARED, NEVER_AVOIDED)).toBe('yes');
  });

  it('never counts what does not make a hit smaller', () => {
    const kinds: EffectKind[] = [
      ...(['heal', 'regeneration', 'moreHealing', 'secondLife', 'escape'] as const),
      ...(['attackSpeed', 'healthCost', 'lockout', 'fasterAttacks', 'lessHealing'] as const),
    ];
    expect(kinds.flatMap((kind) => check({ kind })).filter((fit) => fit !== 'no')).toEqual([]);
  });

  it('gives a hint if something kept a player from getting stunned', () => {
    expect(findFit({ kind: 'freedom' }, { ...STRIKE, avoidedBy: 'IMMUNE' }, NEVER_AVOIDED)).toBe(
      'unsure',
    );
    expect(findFit({ kind: 'freedom' }, STRIKE, NEVER_AVOIDED)).toBe('no');
  });
});

describe('findBestFit', () => {
  it('takes the best one', () => {
    expect(findBestFit(['no', 'unsure', 'yes'])).toBe('yes');
    expect(findBestFit(['no', 'unsure'])).toBe('unsure');
    expect(findBestFit(['no'])).toBe('no');
    expect(findBestFit([])).toBe('no');
  });
});
