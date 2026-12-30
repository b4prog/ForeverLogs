import { findDamageTaken } from '../combat-log/find-damage';
import {
  at,
  BOSS,
  hit,
  KILL,
  MAGE,
  melee,
  meleeLanded,
  NOBODY,
  OTHER_BOSS,
  START,
  state,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { findAvoidableDamage, findPlayerHits, isTold } from './find-player-hits';
import type { KnownBoss } from './mechanic';

const [ICE_RAIN, FROST_BREATH] = [901, 902];
const FROST_WARDEN: KnownBoss = {
  name: 'Frost Warden',
  mechanics: [
    { name: 'Ice Rain', hits: [ICE_RAIN], avoidableBy: 'all' },
    { name: 'Frost Breath', hits: [FROST_BREATH], avoidableBy: 'others' },
  ],
};

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

function attack(spellId: number, target: string, source = boss): string {
  return hit(source, target, {}, { spell: `${spellId.toString()},"Attack",16` });
}

function miss(spellId: number, target: string): string {
  return `SPELL_MISSED,${boss},${target},${spellId.toString()},"Attack",16,RESIST,nil,120,ST`;
}

describe('findPlayerHits', () => {
  /** Gives when each hit came, on whom, with which spell, and whether the player could avoid it. */
  function find(...lines: string[]) {
    const { fight } = readFight(at(100, START), ...lines);
    return findPlayerHits(fight, FROST_WARDEN).map(({ time, player, spell, isAvoidable }) => [
      ...[time / 1000, player, spell?.id, isAvoidable],
    ]);
  }

  it('knows which hits a player could avoid, also if they did no damage', () => {
    const found = find(
      at(101, attack(ICE_RAIN, mage)),
      at(102, miss(ICE_RAIN, mage)),
      at(103, attack(903, mage)),
      at(160, KILL),
    );
    expect(found).toEqual([
      [1, MAGE, ICE_RAIN, true],
      [2, MAGE, ICE_RAIN, true],
      [3, MAGE, 903, false],
    ]);
  });

  it('has each melee hit once, although the log has it twice', () => {
    const found = find(
      at(101, melee(boss, mage)),
      at(101, meleeLanded(boss, mage)),
      at(102, `SWING_MISSED,${boss},${mage},ABSORB,nil,70,70,nil`),
      at(102, meleeLanded(boss, mage, { amount: 0, absorbed: 70 })),
      at(103, `SWING_MISSED,${boss},${mage},DODGE,nil`),
      at(160, KILL),
    );
    expect(found).toEqual([1, 2, 3].map((second) => [second, MAGE, undefined, false]));
  });

  it('knows whom the enemy attacks, even if that player resists its frontal attack', () => {
    const found = find(
      at(101, meleeLanded(boss, warlock)),
      at(102, meleeLanded(boss, mage)),
      at(103, miss(FROST_BREATH, mage)),
      at(103, attack(FROST_BREATH, warlock)),
      at(160, KILL),
    );
    expect(found.slice(2)).toEqual([
      [3, MAGE, FROST_BREATH, false],
      [3, WARLOCK, FROST_BREATH, true],
    ]);
  });

  it('tells what hurt a player who fell, because nobody did it', () => {
    const fall = 'Falling,800,800,-1,1,0,0,0,nil,nil,nil';
    const { fight } = readFight(
      at(100, START),
      at(101, `ENVIRONMENTAL_DAMAGE,${NOBODY},${mage},${state(mage)},${fall}`),
      at(160, KILL),
    );
    expect(findPlayerHits(fight, FROST_WARDEN)).toEqual([
      { time: 1000, player: MAGE, environment: 'Falling', isAvoidable: false, isMissed: false },
    ]);
  });

  it('tells what missed, but not if only a shield kept the player from any damage', () => {
    const absorbed = `SPELL_MISSED,${boss},${mage},903,"Attack",16,ABSORB,nil,509,565,nil,ST`;
    const { fight } = readFight(
      at(100, START),
      at(101, attack(903, mage)),
      at(102, miss(903, mage)),
      at(103, miss(ICE_RAIN, mage)),
      at(104, absorbed),
      at(105, `SWING_MISSED,${boss},${mage},DODGE,nil`),
      at(160, KILL),
    );
    const found = findPlayerHits(fight, FROST_WARDEN);
    expect(found.map(({ isMissed }) => isMissed)).toEqual([false, true, true, false, true]);
    // The player should not have stood in the rain.
    expect(found.map(isTold)).toEqual([true, false, true, true, false]);
  });

  it('only has what hit a player, and nothing after the end', () => {
    const found = find(
      at(101, attack(ICE_RAIN, boss)),
      at(160, attack(ICE_RAIN, warlock)),
      at(160, KILL),
      at(160.05, attack(ICE_RAIN, mage)),
    );
    expect(found).toEqual([[60, WARLOCK, ICE_RAIN, true]]);
  });
});

describe('findAvoidableDamage', () => {
  /** Gives when a player took each damage that this player could have avoided, and with which spell. */
  function find(...lines: string[]) {
    const { fight } = readFight(at(100, START), ...lines, at(160, KILL));
    const found = findAvoidableDamage(fight, FROST_WARDEN, findDamageTaken(fight));
    return [...found].map(({ time, player, spell }) => [time / 1000, player, spell?.id]);
  }

  it('only has the damage that a player could have avoided', () => {
    const found = find(
      at(101, attack(ICE_RAIN, mage)),
      at(101, attack(903, mage)),
      at(101, meleeLanded(boss, mage)),
      at(102, miss(ICE_RAIN, mage)),
      at(103, attack(ICE_RAIN, warlock)),
    );
    expect(found).toEqual([
      [1, MAGE, ICE_RAIN],
      [3, WARLOCK, ICE_RAIN],
    ]);
  });

  it('knows whom the enemy attacks, even if its last attack missed', () => {
    const found = find(
      at(101, meleeLanded(boss, warlock)),
      at(102, `SWING_MISSED,${boss},${mage},DODGE,nil`),
      at(103, attack(FROST_BREATH, mage)),
      at(103, attack(FROST_BREATH, warlock)),
    );
    expect(found).toEqual([[3, WARLOCK, FROST_BREATH]]);
  });

  it('blames the only player whom a frontal attack hurt, if it also came at another one', () => {
    const found = find(
      at(101, meleeLanded(boss, mage)),
      at(102, miss(FROST_BREATH, mage)),
      at(102, attack(FROST_BREATH, warlock)),
      at(110, attack(FROST_BREATH, warlock)),
    );
    expect(found).toEqual([[2, WARLOCK, FROST_BREATH]]);
  });

  it('tells the same attack of two enemies apart', () => {
    const queen = unit(OTHER_BOSS);
    const found = find(
      at(101, meleeLanded(boss, mage)),
      at(101, meleeLanded(queen, warlock)),
      at(102, attack(FROST_BREATH, mage)),
      at(102, attack(FROST_BREATH, warlock)),
      at(102, attack(FROST_BREATH, warlock, queen)),
    );
    expect(found).toEqual([[2, WARLOCK, FROST_BREATH]]);
  });

  it('has nothing if the site does not know the boss', () => {
    const { fight } = readFight(at(100, START), at(101, attack(ICE_RAIN, mage)), at(160, KILL));
    expect(findAvoidableDamage(fight, undefined, findDamageTaken(fight)).size).toBe(0);
  });
});
