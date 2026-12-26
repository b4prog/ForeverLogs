import { AVOIDABLE_ATTACKS } from './avoidable-attacks';
import { findAvoidable, hasAvoidable } from './find-avoidable';
import type { Hit } from './hit';
import { MAGE, WARLOCK } from './testing/invented-log';

describe('findAvoidable', () => {
  const ONYXIA = 1084;
  const DRAGON = creature('10184');

  function creature(id: string) {
    return {
      guid: `Creature-0-5001-249-41-${id}-00004D5E6F`,
      name: 'Enemy',
      flags: 0xa48,
      raidFlags: 0,
    };
  }

  /** Without a spell, this is a melee hit. */
  function hit(time: number, player: string, spellId?: number, source = DRAGON): Hit {
    const spell = spellId === undefined ? undefined : { id: spellId, name: 'Attack', school: 4 };
    return { time, player, source, spell, amount: 100, absorbed: 0, critical: false };
  }

  it.each([
    ['Tail Sweep', 15847, true],
    ['the first piece of Deep Breath', 17086, true],
    ['the last piece of Deep Breath', 17097, true],
    ['Fireball', 18392, false],
  ])('knows whether anybody has to take %s', (_, spellId, isAvoidable) => {
    const taken = hit(1000, MAGE, spellId);
    expect(findAvoidable(ONYXIA, [taken]).has(taken)).toBe(isAvoidable);
  });

  it('leaves out the player whom the enemy hit in melee last before a frontal attack', () => {
    const [breath, breathOnOther] = [hit(3000, MAGE, 18435), hit(3040, WARLOCK, 18435)];
    const [next, nextOnOther] = [hit(9000, MAGE, 18435), hit(9040, WARLOCK, 18435)];
    const hits = [
      hit(1000, MAGE),
      hit(2000, WARLOCK),
      hit(2500, MAGE, undefined, creature('1')),
      breath,
      breathOnOther,
      hit(8000, MAGE),
      next,
      nextOnOther,
      hit(9500, WARLOCK),
    ];
    expect([...findAvoidable(ONYXIA, hits)]).toEqual([breath, nextOnOther]);
  });

  it('does not blame the only player whom a frontal attack hit', () => {
    const hits = [hit(1000, WARLOCK), hit(3000, MAGE, 18435)];
    expect(findAvoidable(ONYXIA, hits).size).toBe(0);
  });

  it('tells two frontal attacks at the same time apart', () => {
    const hits = [hit(3000, MAGE, 18435), hit(3000, WARLOCK, 19983)];
    expect(findAvoidable(ONYXIA, hits).size).toBe(0);
  });

  it('only counts the melee hits of creatures that the raid has to run from', () => {
    const bear = hit(1000, MAGE, undefined, creature('270765'));
    const fall: Hit = { ...bear, environment: 'Falling' };
    expect([...findAvoidable(3342, [bear, hit(2000, MAGE), fall])]).toEqual([bear]);
  });

  it('finds nothing in an encounter without an avoidable attack', () => {
    expect(hasAvoidable(ONYXIA)).toBe(true);
    expect(hasAvoidable(3999)).toBe(false);
    expect(findAvoidable(3999, [hit(1000, MAGE, 15847)]).size).toBe(0);
  });

  it('has each spell only once in an encounter', () => {
    for (const { spells = [], frontalSpells = [] } of AVOIDABLE_ATTACKS.values()) {
      const all = [...spells, ...frontalSpells];
      expect(new Set(all).size).toBe(all.length);
    }
  });
});
