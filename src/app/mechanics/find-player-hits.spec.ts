import {
  at,
  BOSS,
  hit,
  KILL,
  MAGE,
  melee,
  meleeLanded,
  NOBODY,
  START,
  state,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { findPlayerHits } from './find-player-hits';
import type { KnownBoss } from './mechanic';

const [ICE_RAIN, FROST_BREATH] = [901, 902];
const FROST_WARDEN: KnownBoss = {
  name: 'Frost Warden',
  mechanics: [
    { name: 'Ice Rain', hits: [ICE_RAIN], avoidableBy: 'all' },
    { name: 'Frost Breath', hits: [FROST_BREATH], avoidableBy: 'others' },
  ],
};

describe('findPlayerHits', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  /** Gives when each hit came, on whom, with which spell, and whether the player could avoid it. */
  function find(...lines: string[]) {
    const { fight } = readFight(at(100, START), ...lines);
    return findPlayerHits(fight, FROST_WARDEN).map(({ time, player, spell, isAvoidable }) => [
      ...[time / 1000, player, spell?.id, isAvoidable],
    ]);
  }

  const attack = (spellId: number, target: string) =>
    hit(boss, target, {}, { spell: `${spellId.toString()},"Attack",16` });
  const miss = (spellId: number, target: string) =>
    `SPELL_MISSED,${boss},${target},${spellId.toString()},"Attack",16,RESIST,nil,120,ST`;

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
      { time: 1000, player: MAGE, environment: 'Falling', isAvoidable: false },
    ]);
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
