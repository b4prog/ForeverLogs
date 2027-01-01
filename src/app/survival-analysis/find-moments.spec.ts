import {
  BOSS,
  cast,
  death,
  debuff,
  dispel,
  heal,
  hit,
  MAGE,
  OTHER_BOSS,
  shield,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import { findMoments, type Moment } from './find-moments';
import { auraOf, BARRIER, GUARD, recordSurvival, WEAKNESS } from './testing/invented-survival';

describe('findMoments', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  function find(...events: string[]): Moment[] {
    const record = recordSurvival(events);
    return findMoments(record.fight, record.findPlayer(MAGE), record.defenses);
  }

  /** The kind of each moment, and for an aura what happened to it. */
  function read(moments: readonly Moment[]) {
    return moments.map((moment) =>
      moment.kind === 'aura' ? [moment.spell.name, moment.change] : [moment.kind],
    );
  }

  it('has all that happened to the player in the order of the log', () => {
    const moments = find(
      after(1, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(2, hit(boss, mage, { health: 400 }, { amount: 500 })),
      after(2, heal(warlock, mage, {}, { health: 500 })),
      after(3, hit(boss, mage, { health: 200 }, { amount: 100 })),
      after(4, auraOf(GUARD, 'REMOVED', warlock, mage)),
      after(5, hit(boss, mage, { health: 0 }, { amount: 200 })),
      after(5.05, death(mage)),
      after(8, `SPELL_RESURRECT,${warlock},${mage},20484,"Rebirth",8`),
      after(12, cast(mage, { health: 300 })),
      // These are about somebody else.
      ...[after(13, hit(boss, warlock)), after(14, auraOf(GUARD, 'APPLIED', mage, warlock))],
    );
    expect(read(moments)).toEqual([
      ...[['Guard of Ash', 'start'], ['impact'], ['recovery']],
      // The health before the next hit is lower than after the heal, so the player lost some in between.
      ...[['loss'], ['impact'], ['Guard of Ash', 'end'], ['impact'], ['death']],
      ...[['offer'], ['return']],
    ]);
    const places = moments.map(({ index }) => index);
    expect(places).toEqual([...places].sort((one, other) => one - other));
  });

  it('has the offer of a second life once, although the log also has its cast', () => {
    const dawn = '9010,"Second Dawn",2';
    const moments = find(
      after(5, death(mage)),
      after(8, cast(warlock, {}, { spell: dawn, target: mage })),
      after(8.001, `SPELL_RESURRECT,${warlock},${mage},${dawn}`),
      // This one has no offer, so the cast is all that the log has.
      after(20, cast(warlock, {}, { spell: dawn, target: mage })),
    );
    expect(read(moments)).toEqual([['death'], ['offer'], ['use']]);
  });

  it('tells how the stacks of an aura change, without the event that only repeats it', () => {
    const moments = find(
      after(1, debuff('APPLIED', boss, mage)),
      after(2, debuff('APPLIED_DOSE', boss, mage, 2)),
      after(2, debuff('REFRESH', boss, mage)),
      after(3, debuff('REFRESH', boss, mage)),
      after(4, debuff('REMOVED', boss, mage)),
    );
    expect(read(moments)).toEqual(
      ['start', 'stacks', 'renewal', 'end'].map((change) => ['Sunder Armor', change]),
    );
    expect(moments[1]).toMatchObject({ stacks: 2, group: 'risk' });
  });

  it('tells what is left in a shield', () => {
    const [start] = find(after(1, shield('APPLIED', warlock, mage, 300)));
    expect(start).toMatchObject({ change: 'start', absorb: 300, provider: { player: WARLOCK } });
  });

  it('marks what the player lost in death', () => {
    const moments = find(
      after(1, auraOf(BARRIER, 'APPLIED', mage, mage)),
      after(5, auraOf(BARRIER, 'REMOVED', mage, mage)),
      after(5.002, hit(boss, mage, { health: 0 }, { amount: 900 })),
      after(5.05, death(mage)),
    );
    expect(
      moments.flatMap((moment) => (moment.kind === 'aura' ? moment.isLostInDeath : [])),
    ).toEqual([false, true]);
  });

  it('has what changed on the enemies that attacked the player', () => {
    const moments = find(
      after(1, auraOf(WEAKNESS, 'APPLIED', warlock, boss)),
      after(1, auraOf(WEAKNESS, 'APPLIED', warlock, unit(OTHER_BOSS))),
      after(2, hit(boss, mage)),
      after(3, auraOf(WEAKNESS, 'REMOVED', warlock, boss)),
    );
    expect(read(moments)).toEqual([
      ...[['Curse of Frailty', 'start'], ['impact'], ['Curse of Frailty', 'end']],
    ]);
    expect(moments[0]).toMatchObject({ group: 'attacker', enemy: { guid: BOSS } });
  });

  it('tells who removed a debuff', () => {
    const moments = find(after(1, debuff('APPLIED', boss, mage)), after(2, dispel(warlock, mage)));
    expect(moments.at(-1)).toMatchObject({
      kind: 'dispel',
      spell: { name: 'Cleanse' },
      removed: { name: 'Sunder Armor' },
      provider: { player: WARLOCK },
    });
  });

  it('has a potion once, and a cast whose effect the log never shows', () => {
    const potion = { spell: '9007,"Potion of Moss",1' };
    const moments = find(
      after(1, cast(mage, {}, potion)),
      after(1, heal(mage, mage, potion, { health: 1000 })),
      after(2, cast(warlock, {}, { spell: '9008,"Rallying Song",1' })),
    );
    expect(read(moments)).toEqual([['recovery'], ['use']]);
    expect(moments[0]).toMatchObject({ defense: { key: 'potion' } });
  });

  it('ends with the fight', () => {
    expect(
      find(
        after(60.1, auraOf(GUARD, 'APPLIED', warlock, mage)),
        after(60.1, debuff('APPLIED', boss, mage)),
      ),
    ).toEqual([]);
  });
});
