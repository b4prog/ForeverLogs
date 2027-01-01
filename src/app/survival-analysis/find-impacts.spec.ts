import { findDamageTaken } from '../combat-log/find-damage';
import {
  absorb,
  BOSS,
  death,
  hit,
  MAGE,
  melee,
  meleeLanded,
  OTHER_BOSS,
  state,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import type { Impact } from './find-impacts';
import { recordSurvival, survive } from './testing/invented-survival';

describe('findImpacts', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
  const other = unit(OTHER_BOSS);

  function find(...events: string[]): readonly Impact[] {
    return survive(...events).impacts;
  }

  /** An attack with a spell that did not hit, such as `DODGE,nil` or `RESIST,nil,200`. */
  const missed = (how: string, source = boss) =>
    `SPELL_MISSED,${source},${mage},116,"Frostbolt",16,${how},ST`;

  it('has all that the log tells about a hit', () => {
    const blow = { amount: 700, absorbed: 50, blocked: 20, resisted: 30, critical: true };
    expect(find(after(5, hit(boss, mage, { health: 200 }, blow)))).toEqual([
      {
        time: 5000,
        index: expect.any(Number) as unknown,
        source: expect.objectContaining({ guid: BOSS }) as unknown,
        spell: { id: 116, name: 'Frostbolt', school: 16 },
        environment: undefined,
        kind: 'spell',
        school: 16,
        amount: 750,
        absorbed: 50,
        overkill: 0,
        blocked: 20,
        resisted: 30,
        critical: true,
        crushing: false,
        shields: [],
        health: { before: 900, after: 200, max: 1000 },
        isDeadly: false,
        isAfterEnd: false,
      },
    ]);
  });

  it('counts a blow once, although the log has it twice', () => {
    const impacts = find(
      after(5, melee(boss, mage, { amount: 300 })),
      after(5, meleeLanded(boss, mage, { amount: 300 }, { health: 600 })),
      after(7, `SWING_MISSED,${boss},${mage},PARRY,nil`),
    );
    expect(impacts.map(({ kind, amount, avoidedBy }) => [kind, amount, avoidedBy])).toEqual([
      ['blow', 300, undefined],
      ['blow', 0, 'PARRY'],
    ]);
  });

  it('tells how each attack comes', () => {
    const shot = '75,"Auto Shot",1';
    const fall = `ENVIRONMENTAL_DAMAGE,0000000000000000,nil,0x80000000,0x80000000,${mage}`;
    const impacts = find(
      after(1, hit(boss, mage, {}, { spell: shot }).replace('SPELL_DAMAGE', 'RANGE_DAMAGE')),
      after(2, hit(boss, mage).replace('SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE')),
      after(3, hit(boss, mage).replace('SPELL_DAMAGE', 'DAMAGE_SHIELD')),
      after(4, hit(boss, mage).replace('SPELL_DAMAGE', 'DAMAGE_SPLIT')),
      after(5, `${fall},${state(mage)},Falling,80,80,0,1,0,0,0,nil,nil,nil`),
      after(6, missed('DODGE,nil').replace('SPELL_MISSED', 'SPELL_PERIODIC_MISSED')),
    );
    expect(impacts.map(({ kind }) => kind)).toEqual([
      ...['shot', 'tick', 'reflected', 'shared', 'environment', 'tick'],
    ]);
    expect(impacts[4]).toMatchObject({ environment: 'Falling', source: undefined, amount: 80 });
  });

  it('counts a hit that shields absorbed as a whole', () => {
    const [spell, blow, ...others] = find(
      after(5, missed('ABSORB,nil,300,350,1')),
      // The log has a blow twice, also if shields absorbed all of it.
      after(6, `SWING_MISSED,${boss},${mage},ABSORB,nil,400,400,nil`),
      after(6, meleeLanded(boss, mage, { amount: 0, absorbed: 400 }, { health: 900 })),
    );
    expect(spell).toMatchObject({ amount: 300, absorbed: 300, critical: true });
    expect(spell?.avoidedBy).toBeUndefined();
    expect(spell?.health).toBeUndefined();
    expect(blow).toMatchObject({ amount: 400, absorbed: 400, health: { before: 900, after: 900 } });
    expect(others).toEqual([]);
  });

  it('tells what each shield absorbed of a blow', () => {
    const [first, second] = find(
      after(5, absorb(boss, mage, warlock, 80)),
      after(5, absorb(boss, mage, mage, 20)),
      after(5, absorb(other, mage, warlock, 50)),
      after(5, meleeLanded(boss, mage, { amount: 200, absorbed: 100 })),
      after(5, meleeLanded(other, mage, { amount: 100, absorbed: 50 })),
    );
    const parts = (impact?: Impact) =>
      impact?.shields.map(({ shield, source, amount }) => [shield.id, source?.guid, amount]);
    expect(parts(first)).toEqual([
      [17, WARLOCK, 80],
      [17, MAGE, 20],
    ]);
    expect(parts(second)).toEqual([[17, WARLOCK, 50]]);
  });

  it('does not give a hit what a shield absorbed long before', () => {
    const [impact] = find(
      after(4, absorb(boss, mage, warlock, 80)),
      after(5, meleeLanded(boss, mage, { amount: 200 })),
    );
    expect(impact?.shields).toEqual([]);
  });

  it('keeps what the player avoided apart from the damage', () => {
    const impacts = find(
      after(1, missed('RESIST,nil,200')),
      after(2, missed('BLOCK,nil,150')),
      after(3, missed('IMMUNE,nil')),
    );
    expect(
      impacts.map(({ avoidedBy, amount, resisted, blocked }) => [
        ...[avoidedBy, amount, resisted, blocked],
      ]),
    ).toEqual([
      ['RESIST', 0, 200, 0],
      ['BLOCK', 0, 0, 150],
      ['IMMUNE', 0, 0, 0],
    ]);
  });

  it('does not take what a friend did for an attack', () => {
    expect(find(after(5, missed('IMMUNE,nil', warlock)))).toEqual([]);
    // The log blames players for much of what a boss does to them.
    expect(find(after(5, hit(warlock, mage)))).toHaveLength(1);
  });

  it('marks the hit that killed, and what came after the end of the fight', () => {
    const impacts = find(
      after(59, hit(boss, mage, { health: 400 }, { amount: 500 })),
      after(60.02, hit(boss, mage, { health: 0 }, { amount: 900, overkill: 500 })),
      after(60.04, death(mage)),
    );
    expect(
      impacts.map(({ isDeadly, isAfterEnd, overkill }) => [isDeadly, isAfterEnd, overkill]),
    ).toEqual([
      [false, false, 0],
      [true, true, 500],
    ]);
  });

  it('leaves out a maximum that does not fit to the health', () => {
    const [impact] = find(after(5, hit(boss, mage, { health: 500, maxHealth: 0 })));
    expect(impact?.health).toEqual({ before: 600, after: 500, max: undefined });
  });

  it('adds up to the damage of the tables', () => {
    const record = recordSurvival([
      after(1, melee(boss, mage, { amount: 300 })),
      after(1, meleeLanded(boss, mage, { amount: 300, absorbed: 40, blocked: 25 })),
      after(2, hit(boss, mage, { health: 0 }, { amount: 900, overkill: 250, resisted: 60 })),
      after(3, `SWING_MISSED,${boss},${mage},ABSORB,nil,400,400,nil`),
      after(4, missed('ABSORB,nil,300,300,nil')),
      after(5, hit(boss, warlock)),
      after(60.1, hit(boss, mage)),
    ]);
    const sum = (hits: readonly { amount: number }[]) =>
      hits.reduce((all, { amount }) => all + amount, 0);
    const { impacts } = record.findPlayer(MAGE);
    const taken = findDamageTaken(record.fight).filter(({ player }) => player === MAGE);
    expect(sum(impacts.filter(({ isAfterEnd }) => !isAfterEnd))).toBe(sum(taken));
  });
});
