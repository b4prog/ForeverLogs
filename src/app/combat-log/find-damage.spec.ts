import { findDamageByEnemy, findDamageDone, findDamageTaken } from './find-damage';
import type { Hit } from './hit';
import {
  at,
  aura,
  BOSS,
  cast,
  hit,
  IMP,
  KILL,
  MAGE,
  melee,
  meleeLanded,
  NOBODY,
  START,
  state,
  unit,
  WARLOCK,
  WOLF,
} from './testing/invented-log';
import { readFight } from './testing/read-fight';

describe('findDamageDone', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
  const [enemyImp, imp] = [unit(IMP), unit(IMP, '0x2112')];

  /** Finds the damage of a fight that has one of these events every second. */
  function find(...events: string[]): Hit[] {
    const lines = events.map((fields, index) => at(101 + index, fields));
    return findDamageDone(readFight(at(100, START), ...lines, at(160, KILL)).fight);
  }

  it('tells who hurt which enemy, with what and when', () => {
    expect(find(hit(mage, boss, {}, { amount: 250, critical: true }))).toEqual([
      {
        time: 1000,
        player: MAGE,
        pet: undefined,
        spell: { id: 116, name: 'Frostbolt', school: 16 },
        target: { guid: BOSS, name: 'Frost Warden', flags: 0xa48, raidFlags: 0x80000000 },
        amount: 250,
        absorbed: 0,
        blocked: 0,
        resisted: 0,
        critical: true,
      },
    ]);
  });

  it('counts a melee hit once, although the log has it twice', () => {
    const swing = melee(mage, boss, { amount: 40 });
    const landed = meleeLanded(mage, boss, { amount: 40 });
    expect(find(swing, landed)).toMatchObject([{ player: MAGE, amount: 40, critical: false }]);
    expect(find(swing)[0]?.spell).toBeUndefined();
  });

  it('counts what the enemy lost: without the overkill, and with what its shield absorbed', () => {
    const hits = find(
      hit(mage, boss, {}, { amount: 300, overkill: 120 }),
      hit(mage, boss, {}, { amount: 300, absorbed: 45 }),
    );
    expect(hits).toMatchObject([
      { amount: 180, absorbed: 0 },
      { amount: 345, absorbed: 45 },
    ]);
  });

  it('counts a hit that a shield absorbed completely, but not one that did nothing', () => {
    const attack = `SPELL_MISSED,${mage},${boss},116,"Frostbolt",16`;
    const hits = find(
      `${attack},ABSORB,nil,509,565,1,ST`,
      `${attack},ABSORB,nil,294,968,nil,ST`,
      `${attack},RESIST,nil,120,ST`,
      `${attack},IMMUNE,nil,ST`,
    );
    expect(hits).toMatchObject([
      { player: MAGE, amount: 509, absorbed: 509, critical: true },
      { player: MAGE, amount: 294, absorbed: 294, critical: false },
    ]);
  });

  it('gives the damage of a pet to its owner, even if the pet is gone when it hits', () => {
    const lines = [
      at(90, `SPELL_SUMMON,${warlock},${imp},688,"Summon Imp",32`),
      at(100, START),
      at(110, hit(imp, boss)),
      at(120, hit(unit(IMP, '0xa28'), boss)),
      at(160, KILL),
    ];
    expect(findDamageDone(readFight(...lines).fight)).toMatchObject([
      { player: WARLOCK, pet: { guid: IMP } },
      { player: WARLOCK, pet: { guid: IMP } },
    ]);
  });

  it('gives the damage of an enemy to the player who controls it, but not what it does later', () => {
    const control = aura('APPLIED', mage, enemyImp, 605);
    expect(find(control, hit(imp, boss), hit(enemyImp, boss))).toMatchObject([{ player: MAGE }]);
  });

  it('gives each hit of a creature to the player who controls it at that time', () => {
    const lines = [
      at(90, aura('APPLIED', warlock, enemyImp, 11726)),
      at(100, START),
      at(110, hit(imp, boss)),
      at(120, aura('APPLIED', mage, enemyImp, 605)),
      at(130, hit(imp, boss)),
      at(160, KILL),
    ];
    expect(findDamageDone(readFight(...lines).fight)).toMatchObject([
      { player: WARLOCK },
      { player: MAGE },
    ]);
  });

  it('keeps the damage of a pet whose owner is unknown', () => {
    const [found] = find(hit(imp, boss));
    expect(found).toMatchObject({ pet: { guid: IMP }, amount: 100 });
    expect(found?.player).toBeUndefined();
  });

  it('counts what a player does while an enemy controls that player', () => {
    expect(find(hit(unit(MAGE, '0x1248'), boss))).toMatchObject([{ player: MAGE }]);
  });

  it('counts the damage to every creature that is not on the side of the raid', () => {
    const neutral = unit(IMP, '0xa28');
    expect(find(hit(mage, enemyImp), hit(mage, neutral))).toMatchObject([
      { target: { guid: IMP } },
      { target: { guid: IMP } },
    ]);
  });

  it('leaves out all other damage', () => {
    const hits = find(
      `SPELL_SUMMON,${boss},${enemyImp},1,"Called",32`,
      hit(boss, mage),
      hit(boss, imp),
      hit(enemyImp, boss),
      hit(unit(IMP, '0xa28'), boss),
      hit(mage, warlock),
      hit(mage, unit(WARLOCK, '0x1248')),
      hit(mage, imp),
      hit(NOBODY, boss),
    );
    expect(hits).toEqual([]);
  });

  it('counts the killing blow as at the end, although the log has it after the end', () => {
    const lines = [at(100, START), at(160, KILL), at(160.002, hit(mage, boss))];
    expect(findDamageDone(readFight(...lines).fight)).toMatchObject([{ time: 60_000 }]);
  });
});

describe('findDamageTaken', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  /** Finds the damage in a fight that has one of these events every second. */
  function find(...events: string[]): Hit[] {
    const lines = events.map((fields, index) => at(101 + index, fields));
    return findDamageTaken(readFight(at(100, START), ...lines, at(160, KILL)).fight);
  }

  it('tells who took which damage from whom, and when', () => {
    const damage = { amount: 250, blocked: 30, resisted: 50, critical: true };
    expect(find(hit(boss, mage, {}, damage))).toEqual([
      {
        time: 1000,
        player: MAGE,
        source: { guid: BOSS, name: 'Frost Warden', flags: 0xa48, raidFlags: 0x80000000 },
        spell: { id: 116, name: 'Frostbolt', school: 16 },
        amount: 250,
        absorbed: 0,
        overkill: 0,
        blocked: 30,
        resisted: 50,
        critical: true,
      },
    ]);
  });

  it('counts each hit with its full strength', () => {
    const hits = find(
      hit(boss, mage, {}, { amount: 300, overkill: 120 }),
      hit(boss, mage, {}, { amount: 300, absorbed: 45 }),
    );
    expect(hits).toMatchObject([
      { amount: 300, absorbed: 0, overkill: 120 },
      { amount: 345, absorbed: 45, overkill: 0 },
    ]);
  });

  it('counts a melee hit once, as it was when it reached the player', () => {
    const hits = find(
      melee(boss, mage, { amount: 80, absorbed: 20 }),
      meleeLanded(boss, mage, { amount: 90, absorbed: 10 }),
      // Shields absorbed this one completely.
      `SWING_MISSED,${boss},${mage},ABSORB,nil,70,70,nil`,
      meleeLanded(boss, mage, { amount: 0, absorbed: 70 }),
      // The game did not see the boss, so there is no other event for this one.
      meleeLanded(boss, mage, { amount: 60 }),
    );
    expect(hits).toMatchObject([
      { amount: 100, absorbed: 10 },
      { amount: 70, absorbed: 70 },
      { amount: 60, absorbed: 0 },
    ]);
  });

  it('counts a spell that shields absorbed completely, but not one that did nothing', () => {
    const attack = `SPELL_MISSED,${boss},${mage},116,"Frostbolt",16`;
    const hits = find(
      `${attack},ABSORB,nil,509,565,nil,ST`,
      `${attack},RESIST,nil,0,ST`,
      `${attack},IMMUNE,nil,ST`,
      `SWING_MISSED,${boss},${mage},DODGE,nil`,
    );
    expect(hits).toMatchObject([{ player: MAGE, amount: 509, absorbed: 509 }]);
  });

  it('counts the damage from players, from nobody and from the environment', () => {
    const fall = `Falling,800,800,-1,1,0,0,0,nil,nil,nil`;
    const hits = find(
      hit(warlock, mage),
      hit(mage, mage),
      hit(NOBODY, mage),
      `ENVIRONMENTAL_DAMAGE,${NOBODY},${mage},${state(mage)},${fall}`,
    );
    expect(hits).toMatchObject([
      { player: MAGE, source: { guid: WARLOCK } },
      { player: MAGE, source: { guid: MAGE } },
      { player: MAGE, source: undefined },
      { player: MAGE, source: undefined, environment: 'Falling', amount: 800 },
    ]);
  });

  it('counts what a player takes while an enemy controls that player', () => {
    expect(find(hit(mage, unit(WARLOCK, '0x1248')))).toMatchObject([{ player: WARLOCK }]);
  });

  it('leaves out the damage to anyone but players', () => {
    const [pet, totem] = [unit(WOLF, '0x1112'), unit(IMP, '0x2112')];
    expect(find(hit(boss, pet), hit(boss, totem), hit(mage, boss))).toEqual([]);
  });

  it('leaves out what comes after the end of the fight', () => {
    const lines = [
      at(100, START),
      at(160, hit(boss, mage)),
      at(160, KILL),
      at(160.02, hit(boss, warlock)),
    ];
    expect(findDamageTaken(readFight(...lines).fight)).toMatchObject([
      { time: 60_000, player: MAGE },
    ]);
  });

  it('counts a hit from just before the pull as at the pull', () => {
    const lines = [at(100, START), at(99.999, hit(boss, mage)), at(160, KILL)];
    expect(findDamageTaken(readFight(...lines).fight)).toMatchObject([{ time: 0, player: MAGE }]);
  });
});

describe('findDamageByEnemy', () => {
  const [mage, boss, imp, wolf] = [unit(MAGE), unit(BOSS), unit(IMP), unit(WOLF, '0x1112')];

  /** Finds the damage of the boss in a fight that has one of these events every second. */
  function find(...events: string[]): Hit[] {
    const lines = events.map((fields, index) => at(101 + index, fields));
    return findDamageByEnemy(readFight(at(100, START), ...lines, at(160, KILL)).fight, BOSS);
  }

  it('has each hit on the raid with its full strength, and melee hits once', () => {
    const hits = find(
      hit(boss, mage, {}, { amount: 300, overkill: 120, absorbed: 45 }),
      melee(boss, mage, { amount: 40 }),
      meleeLanded(boss, mage, { amount: 40 }),
      hit(boss, wolf, {}, { amount: 70 }),
    );
    expect(hits).toMatchObject([
      { time: 1000, amount: 345, source: { guid: BOSS }, target: { guid: MAGE } },
      { time: 3000, amount: 40 },
      { time: 4000, amount: 70, target: { guid: WOLF } },
    ]);
    expect(hits.map(({ pet }) => pet)).toEqual([undefined, undefined, undefined]);
  });

  it('has what the creatures of the boss did', () => {
    const hits = find(cast(imp, { owner: BOSS }), hit(imp, mage, {}, { amount: 25 }));
    expect(hits).toMatchObject([{ amount: 25, pet: { guid: IMP } }]);
  });

  it('leaves out what others did, what hurt no one of the raid, and what came after the end', () => {
    const { fight } = readFight(
      at(100, START),
      at(101, hit(imp, mage)),
      at(102, hit(mage, boss)),
      at(103, hit(boss, imp)),
      at(160, KILL),
      at(160.05, hit(boss, mage)),
    );
    expect(findDamageByEnemy(fight, BOSS)).toEqual([]);
  });
});
