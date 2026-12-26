import {
  at,
  BOSS,
  cast,
  heal,
  hit,
  KILL,
  MAGE,
  meleeLanded,
  START,
  unit,
  WARLOCK,
  WOLF,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { findOutput, OutputTally } from './output';

describe('findOutput', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
  const { fight } = readFight(
    at(100, START),
    at(101, hit(mage, boss, {}, { amount: 500 })),
    at(102, heal(mage, mage, { amount: 499 })),
    at(103, hit(warlock, boss, {}, { amount: 100 })),
    at(104, heal(warlock, mage, { amount: 300, overhealing: 199 })),
    at(105, meleeLanded(boss, mage, { amount: 60 })),
    at(160, KILL),
  );

  it('has the damage of a player who hurts more than they heal', () => {
    expect(findOutput(fight, MAGE)).toMatchObject({ kind: 'Damage', hits: [{ amount: 500 }] });
  });

  it('has the healing of a player who heals more than they hurt', () => {
    expect(findOutput(fight, WARLOCK)).toMatchObject({ kind: 'Healing', hits: [{ amount: 101 }] });
  });

  it('has the damage of a boss', () => {
    expect(findOutput(fight, BOSS)).toMatchObject({ kind: 'Damage', hits: [{ amount: 60 }] });
  });

  it('has the damage of a player who did nothing', () => {
    expect(findOutput(fight, 'Player-5001-0C0C0C0C')).toEqual({ kind: 'Damage', hits: [] });
  });
});

describe('OutputTally', () => {
  const [mage, wolf, boss] = [unit(MAGE), unit(WOLF, '0x1112'), unit(BOSS)];
  const { fight } = readFight(
    at(100, START),
    at(100, cast(wolf, { owner: MAGE })),
    at(100.5, hit(mage, boss, {}, { amount: 100 })),
    at(110, hit(mage, boss, {}, { amount: 200 })),
    at(120, hit(wolf, boss, {}, { amount: 900, spell: '17253,"Bite",1' })),
    at(120, hit(mage, boss, {}, { amount: 0, spell: '133,"Fireball",4' })),
    at(160, KILL),
  );
  const tally = new OutputTally(findOutput(fight, MAGE).hits);

  it('adds up what each ability did until a time, with the hit at that time', () => {
    expect(tally.until(9999).amount).toBe(100);
    expect(tally.until(10_000)).toEqual({
      amount: 300,
      perSecond: 30,
      abilities: [
        { id: 'Frostbolt', name: 'Frostbolt', spellId: 116, amount: 300, share: 1, perSecond: 30 },
      ],
    });
  });

  it('has the most important ability first, names the pet, and leaves out what did nothing', () => {
    const { amount, abilities } = tally.until(20_000);
    expect(amount).toBe(1200);
    expect(abilities).toMatchObject([
      { name: 'Bite', detail: 'Greyfang', amount: 900, share: 0.75, perSecond: 45 },
      { name: 'Frostbolt', amount: 300, share: 0.25, perSecond: 15 },
    ]);
  });

  it('goes back to less when the visitor does, and has nothing at the pull', () => {
    tally.until(60_000);
    expect(tally.until(0)).toEqual({ amount: 0, perSecond: 0, abilities: [] });
  });

  it('counts at least a second', () => {
    expect(tally.until(500).perSecond).toBe(100);
  });
});
