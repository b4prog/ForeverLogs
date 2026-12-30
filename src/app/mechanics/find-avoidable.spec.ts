import type { Hit } from '../combat-log/hit';
import { MAGE, WARLOCK } from '../combat-log/testing/invented-log';
import { findAvoidable, hasAvoidable } from './find-avoidable';
import type { KnownBoss, Mechanic } from './mechanic';

const [ICE_RAIN, ICE_POOL, FROST_BREATH, ICE_CLEAVE, FROSTBOLT] = [901, 902, 903, 904, 905];
const UNAVOIDABLE: Mechanic = { name: 'Frostbolt', hits: [FROSTBOLT] };
const FROST_WARDEN: KnownBoss = {
  name: 'Frost Warden',
  mechanics: [
    { name: 'Ice Rain', hits: [ICE_RAIN, ICE_POOL], avoidableBy: 'all' },
    { name: 'Frost Breath', hits: [FROST_BREATH], avoidableBy: 'others' },
    { name: 'Ice Cleave', hits: [ICE_CLEAVE], avoidableBy: 'others' },
    UNAVOIDABLE,
  ],
  avoidableCreatures: ['250003'],
};

describe('findAvoidable', () => {
  const WARDEN = creature('250001');

  function creature(id: string) {
    return {
      guid: `Creature-0-5001-3052-41-${id}-00004D5E6F`,
      name: 'Enemy',
      flags: 0xa48,
      raidFlags: 0,
    };
  }

  /** Without a spell, this is a melee hit. */
  function hit(time: number, player: string, spellId?: number, source = WARDEN): Hit {
    const spell = spellId === undefined ? undefined : { id: spellId, name: 'Attack', school: 16 };
    return { time, player, source, spell, amount: 100, absorbed: 0, critical: false };
  }

  it.each([
    ['a spell that everybody can avoid', ICE_RAIN, true],
    ['another spell of the same mechanic', ICE_POOL, true],
    ['a spell that nobody can avoid', FROSTBOLT, false],
    ['a spell that the site does not know', 906, false],
  ])('knows whether anybody has to take %s', (_, spellId, isAvoidable) => {
    const taken = hit(1000, MAGE, spellId);
    expect(findAvoidable(FROST_WARDEN, [taken]).has(taken)).toBe(isAvoidable);
  });

  it('leaves out the player whom the enemy hit in melee last before a frontal attack', () => {
    const [breath, breathOnOther] = [
      hit(3000, MAGE, FROST_BREATH),
      hit(3040, WARLOCK, FROST_BREATH),
    ];
    const [next, nextOnOther] = [hit(9000, MAGE, FROST_BREATH), hit(9040, WARLOCK, FROST_BREATH)];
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
    expect([...findAvoidable(FROST_WARDEN, hits)]).toEqual([breath, nextOnOther]);
  });

  it('leaves out the player whom the enemy hits in melee next if it hit none of them before', () => {
    const [breath, onOther] = [hit(3000, MAGE, FROST_BREATH), hit(3040, WARLOCK, FROST_BREATH)];
    const later = [hit(4000, WARLOCK), hit(5000, MAGE)];
    expect([...findAvoidable(FROST_WARDEN, [breath, onOther, ...later])]).toEqual([breath]);
    // Without any melee hit, it is the first one whom the breath hit.
    expect([...findAvoidable(FROST_WARDEN, [breath, onOther])]).toEqual([onOther]);
  });

  it('does not blame the only player whom a frontal attack hit', () => {
    const hits = [hit(1000, WARLOCK), hit(3000, MAGE, FROST_BREATH)];
    expect(findAvoidable(FROST_WARDEN, hits).size).toBe(0);
  });

  it('tells two frontal attacks at the same time apart', () => {
    const hits = [hit(3000, MAGE, FROST_BREATH), hit(3000, WARLOCK, ICE_CLEAVE)];
    expect(findAvoidable(FROST_WARDEN, hits).size).toBe(0);
  });

  it('only counts the melee hits of creatures that the raid has to run from', () => {
    const wolf = hit(1000, MAGE, undefined, creature('250003'));
    const fall: Hit = { ...wolf, environment: 'Falling' };
    expect([...findAvoidable(FROST_WARDEN, [wolf, hit(2000, MAGE), fall])]).toEqual([wolf]);
  });

  it('finds nothing if the site does not know the boss', () => {
    expect(findAvoidable(undefined, [hit(1000, MAGE, ICE_RAIN)]).size).toBe(0);
  });
});

describe('hasAvoidable', () => {
  const { mechanics, ...withCreatures } = FROST_WARDEN;

  it.each<[string, KnownBoss | undefined, boolean]>([
    ['with attacks that players can avoid', { name: 'Frost Warden', mechanics }, true],
    ['with creatures that players can run from', { ...withCreatures, mechanics: [] }, true],
    ['without any of them', { name: 'Frost Warden', mechanics: [UNAVOIDABLE] }, false],
    ['that the site does not know', undefined, false],
  ])('knows whether there is something to avoid at a boss %s', (_, boss, expected) => {
    expect(hasAvoidable(boss)).toBe(expected);
  });
});
