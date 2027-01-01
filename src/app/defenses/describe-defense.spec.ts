import { ALL_SCHOOLS, FIRE, FROST, MAGIC, PHYSICAL, SHADOW } from '../combat-log/school';
import type { Defense, DefenseEffect, Scope } from './defense';
import { describeEffects, type Family, findFamily, isRisk, nameSchools } from './describe-defense';

describe('nameSchools', () => {
  it.each([
    ['physical', PHYSICAL],
    ['fire and frost', FIRE | FROST],
    ['fire, frost and shadow', FIRE | FROST | SHADOW],
    ['magic', MAGIC],
    ['any', ALL_SCHOOLS],
    ['', 0],
  ])('calls them %s', (name, schools) => {
    expect(nameSchools(schools)).toBe(name);
  });
});

describe('describeEffects', () => {
  it.each<[string, DefenseEffect, Scope?]>([
    ['20% less physical damage taken', { kind: 'lessDamage', percent: 20, schools: PHYSICAL }],
    ['10% less damage done', { kind: 'lessDamage', percent: 10 }, 'attacker'],
    ['less ranged damage taken', { kind: 'lessDamage', isRanged: true }],
    ['absorbs 1,200 fire damage', { kind: 'absorb', points: 1200, schools: FIRE }],
    ['absorbs damage', { kind: 'absorb' }],
    ['immune to magic damage', { kind: 'immunity', schools: MAGIC }],
    ['heals 400', { kind: 'heal', points: 400 }],
    ['heals', { kind: 'heal' }],
    ['60 more frost resistance', { kind: 'resistance', points: 60, schools: FROST }],
    ['more magic resistance', { kind: 'resistance' }],
    ['10% less armor per stack', { kind: 'lessArmor', percent: 10, isPerStack: true }],
  ])('says "%s"', (text, effect, scope = 'self') => {
    expect(describeEffects({ effects: [effect], scope })).toBe(text);
  });

  it('puts several effects into one text', () => {
    const effects: DefenseEffect[] = [
      { kind: 'armor', percent: 20 },
      { kind: 'maxHealth', points: 600 },
    ];
    expect(describeEffects({ effects, scope: 'self' })).toBe(
      '20% more armor, 600 more maximum health',
    );
  });
});

describe('findFamily', () => {
  const DEFENSE: Defense = {
    key: 'bark',
    name: 'Bark',
    origin: 'Druid',
    scope: 'self',
    activation: 'cooldown',
    effects: [{ kind: 'lessDamage' }],
  };

  it.each<[Family, Partial<Defense>]>([
    ['Personal cooldowns', {}],
    ['Active mitigation', { activation: 'rotation' }],
    ['Other abilities', { activation: 'standing' }],
    ['External and raid protection', { scope: 'ally' }],
    ['External and raid protection', { scope: 'group', activation: 'standing' }],
    ['Attacker debuffs', { scope: 'attacker', origin: 'item' }],
    ['Items and equipment', { origin: 'set', scope: 'ally' }],
    ['Consumables', { origin: 'consumable' }],
    ['Risks', { origin: 'enemy', scope: 'victim', effects: [{ kind: 'moreDamage' }] }],
  ])('puts something into the family "%s"', (family, changes) => {
    expect(findFamily({ ...DEFENSE, ...changes })).toBe(family);
  });

  it('goes by what a defense does first', () => {
    expect(isRisk({ effects: [{ kind: 'lessDamage' }, { kind: 'moreDamage' }] })).toBe(false);
    expect(isRisk({ effects: [{ kind: 'moreDamage' }, { kind: 'lessDamage' }] })).toBe(true);
  });
});
