import {
  at,
  aura,
  BOSS,
  cast,
  castStart,
  combatantInfo,
  death,
  hit,
  KILL,
  MAGE,
  OTHER_BOSS,
  START,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { findOccurrences } from './find-occurrences';
import type { KnownBoss, Mechanic } from './mechanic';

const [BOMB, SLAM, CHILL, SPRING] = [901, 902, 903, 904];
const [ICE_HIT, SHARD_HIT, SLUSH_HIT] = [911, 912, 913];
/** What the bomb of a player leaves when it is over. */
const ICE: Mechanic = {
  name: 'Ice Pool',
  signal: { kind: 'pool', leftBy: 'aura', spells: [BOMB] },
  hits: [ICE_HIT, SHARD_HIT],
  avoidableBy: 'all',
};
/** What an enemy leaves where it slams the ground. It hurts after 4 seconds. */
const SLUSH: Mechanic = {
  name: 'Slush',
  signal: { kind: 'pool', leftBy: 'cast', spells: [SLAM], delay: 4000 },
  hits: [SLUSH_HIT],
};
/** It works after 2 seconds, and frees a single player from the chill. */
const WARM_SPRING: Mechanic = {
  name: 'Warm Spring',
  signal: { kind: 'pool', leftBy: 'cast', spells: [SPRING], delay: 2000, clears: CHILL },
};

describe('findPools', () => {
  const PRIEST = 'Player-5001-0B0B0B0B';
  const [mage, warlock, priest] = [unit(MAGE), unit(WARLOCK), unit(PRIEST)];
  const [boss, queen] = [unit(BOSS), unit(OTHER_BOSS)];

  /** Finds what one mechanic did in a fight that takes 60 seconds and starts at second 100. */
  function find(mechanic: Mechanic, ...lines: string[]) {
    const { fight } = readFight(
      at(100, START),
      ...[MAGE, WARLOCK, PRIEST].map((guid) => at(100, combatantInfo(guid, 1482))),
      ...lines,
      at(160, KILL),
    );
    const known: KnownBoss = { name: 'Frost Warden', mechanics: [mechanic] };
    return findOccurrences(fight, known);
  }

  /** Where each pool is, and when it hit whom, in seconds after the pull. */
  function listHits(...parameters: Parameters<typeof find>) {
    return find(...parameters).map(({ place, hits }) => [
      place?.x,
      ...hits.map(({ time }) => time / 1000),
    ]);
  }

  /** Where each pool is, and who used it up at what time, in seconds after the pull. */
  function listUses(...lines: string[]) {
    return find(WARM_SPRING, ...lines).map(({ place, usedBy, to }) => [
      place?.x,
      usedBy,
      to / 1000,
    ]);
  }

  /** The log has the place of a unit with everything that it casts. */
  function stand(second: number, who: string, x: number, y = 0): string {
    return at(second, cast(who, { x, y, facing: 1 }));
  }

  function bomb(change: string, second: number, player = mage, source = boss): string {
    return at(second, aura(change, source, player, BOMB));
  }

  function slam(second: number, x: number, source = boss): string {
    return at(second, cast(source, { x, y: 0, facing: 1 }, { spell: '902,"Slam",1' }));
  }

  function spring(second: number, x: number): string {
    return at(second, cast(queen, { x, y: 0 }, { spell: '904,"Warm Spring",16' }));
  }

  function chill(change: string, second: number, player = mage): string {
    return at(second, aura(change, boss, player, CHILL));
  }

  function attack(second: number, spellId: number, player: string, x: number): string {
    return at(second, hit(boss, player, { x, y: 0 }, { spell: `${spellId.toString()},"Cold",16` }));
  }

  it('finds what a debuff leaves where its player is, until the end of the fight', () => {
    const [pool, ...others] = find(
      ICE,
      bomb('APPLIED', 105),
      // The mage walks 4 yards in 2 seconds, and the bomb is over in the middle of that.
      ...[stand(109, mage, 20, 5), stand(111, mage, 24, 5)],
      bomb('REMOVED', 110),
      stand(112, mage, 50),
    );
    expect(pool).toEqual({
      mechanic: ICE,
      // The log does not have the spell yet, but only that of the bomb.
      spell: { id: ICE_HIT, name: 'Ice Pool', school: 64 },
      ...{ from: 10_000, activeFrom: 10_000, to: 60_000 },
      place: { x: 22, y: 5, facing: 1 },
      ...{ stacks: [], hits: [], isStopped: false },
    });
    expect(others).toEqual([]);
  });

  it('finds what a cast leaves where its enemy is, which can need some time to hurt', () => {
    const [pool] = find(
      SLUSH,
      ...[at(103, castStart(boss, '902,"Slam",1')), slam(105, 20), slam(150, 30)],
      stand(106, boss, 40),
    );
    expect(pool).toMatchObject({ from: 5000, activeFrom: 9000, to: 60_000 });
    expect(pool?.place).toEqual({ x: 20, y: 0, facing: 1 });
    expect(pool?.unit).toBeUndefined();
  });

  it('has the name and the school of the pool itself if that hits somebody in the fight', () => {
    const pools = find(
      ICE,
      attack(103, SLUSH_HIT, mage, 0),
      bomb('REMOVED', 105),
      bomb('REMOVED', 110, warlock),
      attack(130, SHARD_HIT, mage, 0),
      attack(131, ICE_HIT, mage, 0),
    );
    const spell = { id: SHARD_HIT, name: 'Cold', school: 16 };
    expect(pools.map((pool) => pool.spell)).toEqual([spell, spell]);
  });

  it('has the spell of what left a pool that has no other one', () => {
    const [pool] = find(WARM_SPRING, spring(110, 5));
    expect(pool?.spell).toEqual({ id: SPRING, name: 'Warm Spring', school: 16 });
  });

  it('leaves out what goes on until the end, what nobody finished, other spells and the wrong side', () => {
    const bombs = [
      ...[bomb('APPLIED', 105), bomb('APPLIED', 106, warlock), bomb('REMOVED', 160, warlock)],
      ...[bomb('APPLIED', 107, boss), bomb('REMOVED', 108, boss)],
      ...[chill('APPLIED', 107), chill('REMOVED', 108)],
    ];
    expect(find(ICE, ...bombs)).toEqual([]);
    const slams = [slam(105, 20, mage), at(110, castStart(boss, '902,"Slam",1'))];
    expect(find(SLUSH, ...slams)).toEqual([]);
  });

  it('gives a hit to the pool next to the player, whoever caused it', () => {
    const bombs = [
      ...[stand(102, mage, 0), stand(103, warlock, 20)],
      ...[bomb('REMOVED', 102), bomb('REMOVED', 103, warlock, queen)],
    ];
    const hits = [
      ...[attack(105, ICE_HIT, warlock, 9), attack(106, ICE_HIT, mage, 11)],
      ...[attack(110, ICE_HIT, priest, 30), attack(150, ICE_HIT, priest, -8)],
    ];
    expect(listHits(ICE, ...bombs, ...hits)).toEqual([
      [0, 5, 50],
      [20, 6, 10],
    ]);
  });

  it('does not blame a pool that cannot hurt yet', () => {
    const slams = [slam(105, 0), slam(110, 20)];
    const hits = [13.9, 14].map((second) => attack(100 + second, SLUSH_HIT, mage, 19));
    expect(listHits(SLUSH, ...slams, ...hits)).toEqual([
      [0, 13.9],
      [20, 14],
    ]);
  });

  it('has the hits without a pool that the log misses', () => {
    const lines = [attack(103, ICE_HIT, mage, 20), stand(104, mage, 0), bomb('REMOVED', 105)];
    expect(listHits(ICE, ...lines)).toEqual([[undefined, 3], [0]]);
  });

  it('gives a hit to the last pool if the log never tells where the players are', () => {
    const miss = `SPELL_MISSED,${boss},${mage},${ICE_HIT.toString()},"Cold",16,RESIST,nil,120,ST`;
    const pools = find(ICE, bomb('REMOVED', 105), bomb('REMOVED', 110, warlock), at(120, miss));
    expect(pools.map(({ from, place, hits }) => [from, place, hits.length])).toEqual([
      [5000, undefined, 0],
      [10_000, undefined, 1],
    ]);
  });

  it('is used up by the first player whom it frees', () => {
    const lines = [
      ...[spring(105, 0), stand(105, mage, 30), stand(105, warlock, 3), stand(105, priest, 3)],
      ...[chill('APPLIED', 106), chill('APPLIED', 106, warlock), chill('APPLIED', 106, priest)],
      // This one is too far away.
      chill('REMOVED', 108),
      ...[chill('REMOVED', 110, warlock), chill('REMOVED', 111, priest)],
    ];
    expect(listUses(...lines)).toEqual([[0, WARLOCK, 10]]);
  });

  it('stays until the end if nobody uses it up', () => {
    const lines = [spring(105, 0), stand(105, mage, 3), chill('APPLIED', 106)];
    expect(listUses(...lines)).toEqual([[0, undefined, 60]]);
    // Something else takes away another debuff there.
    const bombs = [bomb('APPLIED', 106), bomb('REMOVED', 110)];
    expect(listUses(...lines, ...bombs)).toEqual([[0, undefined, 60]]);
  });

  it('frees a player who comes up to 10 yards close, as the log has it', () => {
    const lines = [spring(105, 0), chill('APPLIED', 106)];
    const useAt = (x: number) => [stand(110, mage, x), chill('REMOVED', 110)];
    expect(listUses(...lines, ...useAt(10))).toEqual([[0, MAGE, 10]]);
    expect(listUses(...lines, ...useAt(10.1))).toEqual([[0, undefined, 60]]);
  });

  it('frees nobody before it works', () => {
    const lines = [
      ...[spring(105, 0), spring(110, 5), stand(105, mage, 4), stand(105, warlock, 4)],
      ...[chill('APPLIED', 106), chill('APPLIED', 106, warlock)],
      ...[chill('REMOVED', 111.9), chill('REMOVED', 112, warlock)],
    ];
    expect(listUses(...lines)).toEqual([
      [0, MAGE, 11.9],
      [5, WARLOCK, 12],
    ]);
  });

  it('is the closest one that is left, in the order in which the players come', () => {
    const lines = [
      ...[spring(105, 0), spring(105, 8), stand(105, mage, 5), stand(105, warlock, 6)],
      ...[chill('APPLIED', 106), chill('APPLIED', 107, warlock)],
      ...[chill('REMOVED', 110, warlock), chill('REMOVED', 112)],
    ];
    expect(listUses(...lines)).toEqual([
      [0, MAGE, 12],
      [8, WARLOCK, 10],
    ]);
  });

  it('is not used up by the death of a player, or by the end of the fight', () => {
    const lines = [spring(105, 0), stand(105, mage, 3), chill('APPLIED', 106)];
    const dying = [chill('REMOVED', 109.95), at(110, death(mage))];
    expect(listUses(...lines, ...dying)).toEqual([[0, undefined, 60]]);
    expect(listUses(...lines, chill('REMOVED', 160))).toEqual([[0, undefined, 60]]);
  });

  it('is used up by a player who dies later, or while somebody else dies', () => {
    const lines = [spring(105, 0), stand(105, mage, 3), chill('APPLIED', 106)];
    const freed = [chill('REMOVED', 110), at(110, death(warlock)), at(110.6, death(mage))];
    expect(listUses(...lines, ...freed)).toEqual([[0, MAGE, 10]]);
    const again = [at(101, death(mage)), at(102, cast(mage)), chill('REMOVED', 110)];
    expect(listUses(...lines, ...again)).toEqual([[0, MAGE, 10]]);
  });

  it('is used up by nobody if the log never tells where the players are', () => {
    const lines = [spring(105, 0), chill('APPLIED', 106), chill('REMOVED', 110)];
    expect(listUses(...lines)).toEqual([[0, undefined, 60]]);
  });
});
