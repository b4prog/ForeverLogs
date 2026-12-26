import { findHealing, findHealingTaken } from './find-healing';
import type { Hit } from './hit';
import {
  absorb,
  at,
  aura,
  BOSS,
  heal,
  hit,
  IMP,
  KILL,
  MAGE,
  NOBODY,
  OTHER_BOSS,
  shield,
  START,
  unit,
  WARLOCK,
  WOLF,
} from './testing/invented-log';
import { readFight } from './testing/read-fight';

describe('findHealing', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  /** Finds the healing in a fight that has one of these events every second. */
  function find(...events: string[]): Hit[] {
    const lines = events.map((fields, index) => at(101 + index, fields));
    return findHealing(readFight(at(100, START), ...lines, at(160, KILL)).fight);
  }

  it('tells who healed whom, with what and when, and how much of it was too much', () => {
    expect(find(heal(mage, warlock, { amount: 250, overhealing: 60, critical: true }))).toEqual([
      {
        time: 1000,
        player: MAGE,
        spell: { id: 2054, name: 'Heal', school: 2 },
        target: {
          guid: WARLOCK,
          name: 'Morthan-Duskweaver-Normal-EU',
          flags: 0x512,
          raidFlags: 0x80000000,
        },
        amount: 190,
        absorbed: 0,
        overhealing: 60,
        critical: true,
      },
    ]);
  });

  it('counts what a shield absorbs for the player who cast it', () => {
    const attack = '116,"Frostbolt",16';
    const hits = find(
      absorb(boss, warlock, mage, 70),
      absorb(boss, warlock, mage, 30).replace(`${warlock},`, `${warlock},${attack},`),
    );
    const [first] = hits;
    expect(hits).toMatchObject([{ amount: 70 }, { amount: 30, spell: first?.spell }]);
    expect(first).toEqual({
      time: 1000,
      player: MAGE,
      spell: { id: 17, name: 'Power Word: Shield', school: 2 },
      target: expect.objectContaining({ guid: WARLOCK }) as unknown,
      amount: 70,
      absorbed: 70,
      critical: false,
    });
  });

  it('counts what a shield could still absorb when it ends as overhealing', () => {
    const hits = find(
      shield('APPLIED', mage, warlock, 500),
      // What was left of the shield before does not count.
      shield('REFRESH', mage, warlock, 500),
      shield('REMOVED', mage, warlock, 350),
      // This one absorbed all that it could.
      shield('REMOVED', mage, warlock, 0),
      aura('REMOVED', mage, warlock),
    );
    expect(hits).toMatchObject([
      {
        time: 3000,
        player: MAGE,
        spell: { name: 'Power Word: Shield' },
        target: { guid: WARLOCK },
        amount: 0,
        absorbed: 0,
        overhealing: 350,
        isLeftover: true,
      },
    ]);
  });

  it('counts the healing on pets and on friendly creatures', () => {
    const friend = unit(OTHER_BOSS, '0xa18');
    expect(find(heal(mage, unit(WOLF, '0x1112')), heal(mage, friend))).toMatchObject([
      { target: { guid: WOLF } },
      { target: { guid: OTHER_BOSS } },
    ]);
  });

  it('gives the healing of a totem to its owner', () => {
    const totem = unit(IMP, '0x2112');
    const lines = [
      at(90, `SPELL_SUMMON,${warlock},${totem},688,"Healing Stream",8`),
      at(100, START),
      at(110, heal(totem, mage)),
      at(160, KILL),
    ];
    expect(findHealing(readFight(...lines).fight)).toMatchObject([
      { player: WARLOCK, pet: { guid: IMP }, target: { guid: MAGE } },
    ]);
  });

  it('counts what a player heals while an enemy controls that player', () => {
    const controlled = unit(MAGE, '0x1248');
    expect(find(heal(controlled, controlled))).toMatchObject([{ player: MAGE }]);
  });

  it('leaves out all other healing', () => {
    const hits = find(
      heal(boss, boss),
      heal(NOBODY, mage),
      absorb(mage, boss, boss, 90),
      shield('REMOVED', boss, boss, 400),
      hit(boss, mage),
    );
    expect(hits).toEqual([]);
  });

  it('leaves out what comes after the end of the fight', () => {
    const lines = [
      at(100, START),
      at(160, heal(mage, warlock)),
      at(160, KILL),
      at(160.02, heal(mage, mage)),
      at(160.03, shield('REMOVED', mage, mage, 100)),
    ];
    expect(findHealing(readFight(...lines).fight)).toMatchObject([
      { time: 60_000, target: { guid: WARLOCK } },
    ]);
  });
});

describe('findHealingTaken', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  function find(...events: string[]): Hit[] {
    const lines = events.map((fields, index) => at(101 + index, fields));
    return findHealingTaken(readFight(at(100, START), ...lines, at(160, KILL)).fight);
  }

  it('tells who got healing and shields from whom', () => {
    const hits = find(
      heal(mage, warlock, { amount: 250, overhealing: 60, critical: true }),
      absorb(boss, warlock, mage, 70),
      shield('REMOVED', mage, warlock, 350),
    );
    expect(hits).toMatchObject([
      { time: 1000, player: WARLOCK, source: { guid: MAGE }, amount: 190, overhealing: 60 },
      { time: 2000, player: WARLOCK, source: { guid: MAGE }, amount: 70, absorbed: 70 },
      { time: 3000, player: WARLOCK, source: { guid: MAGE }, amount: 0, isLeftover: true },
    ]);
    expect(hits.filter((hit) => hit.target ?? hit.pet)).toEqual([]);
  });

  it('counts whoever healed, also if the log does not tell', () => {
    expect(find(heal(boss, mage), heal(NOBODY, mage))).toMatchObject([
      { player: MAGE, source: { guid: BOSS } },
      { player: MAGE, source: undefined },
    ]);
  });

  it('gives the healing of a totem to its owner', () => {
    const totem = unit(IMP, '0x2112');
    const hits = find(`SPELL_SUMMON,${warlock},${totem},688,"Healing Stream",8`, heal(totem, mage));
    expect(hits).toMatchObject([
      {
        player: MAGE,
        source: { guid: WARLOCK, name: 'Morthan-Duskweaver-Normal-EU' },
        pet: { guid: IMP },
      },
    ]);
  });

  it('gives the healing of a pet to its owner, also if the log does not name the owner', () => {
    const hits = find(
      hit(boss, unit(IMP, '0x1112'), { owner: WARLOCK }),
      heal(unit(IMP, '0x1112'), mage),
    );
    expect(hits).toMatchObject([{ source: { guid: WARLOCK, name: '' }, pet: { guid: IMP } }]);
  });

  it('keeps a totem as the source if its owner is unknown', () => {
    expect(find(heal(unit(IMP, '0x2112'), mage))).toMatchObject([{ source: { guid: IMP } }]);
  });

  it('leaves out the healing on anyone else, and what comes after the end of the fight', () => {
    const lines = [
      at(100, START),
      at(110, heal(mage, unit(WOLF, '0x1112'))),
      at(110, heal(mage, boss)),
      at(110, hit(boss, mage)),
      at(160, KILL),
      at(160.02, heal(mage, mage)),
    ];
    expect(findHealingTaken(readFight(...lines).fight)).toEqual([]);
  });
});
