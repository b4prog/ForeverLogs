import {
  BOSS,
  cast,
  death,
  debuff,
  dispel,
  heal,
  hit,
  instakill,
  MAGE,
  meleeLanded,
  absorb,
  shield,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import { findMoments } from '../survival-analysis/find-moments';
import {
  auraOf,
  BARRIER,
  GUARD,
  IDOL,
  recordSurvival,
  WEAKNESS,
} from '../survival-analysis/testing/invented-survival';
import { describeMoments, type MomentTexts } from './describe-moment';

describe('describeMoments', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  function describeEvents(...events: string[]): MomentTexts[] {
    const record = recordSurvival(events);
    const players = new Map(record.fight.players.map((player) => [player.guid, player]));
    const moments = findMoments(record.fight, record.findPlayer(MAGE), record.defenses);
    return describeMoments(moments, players);
  }

  /** What a visitor reads in the rows. */
  function read(...events: string[]): string[][] {
    return describeEvents(...events).map(({ title, detail, change, health }) => [
      ...[title, detail, change, health],
    ]);
  }

  it('has a hit with its details, and what it did to the health', () => {
    expect(
      read(
        after(1, shield('APPLIED', warlock, mage, 300)),
        after(2, absorb(boss, mage, warlock, 300)),
        after(2, meleeLanded(boss, mage, { amount: 500, absorbed: 300 }, { health: 400 })),
        after(3, `SWING_MISSED,${boss},${mage},DODGE,nil`),
      ),
    ).toEqual([
      ['Power Word: Shield', 'from Morthan Duskweaver, 300 left to absorb', 'starts', ''],
      [
        'Melee',
        'from Frost Warden, 300 absorbed by Power Word: Shield, covered',
        ...['−500', '400 of 1,000 (40.0%)'],
      ],
      ['Melee', 'from Frost Warden, covered', 'dodged', ''],
    ]);
  });

  it('only opens the attacks', () => {
    const rows = describeEvents(
      after(1, hit(boss, mage, { health: 500 })),
      after(2, heal(mage, mage, {}, { health: 700 })),
    );
    expect(rows.map(({ cover }) => cover?.impact.time)).toEqual([1000, undefined]);
    expect(rows.map(({ trend }) => trend)).toEqual(['loss', 'gain']);
  });

  it('has the heals and the effects with who gave them', () => {
    expect(
      read(
        after(1, heal(warlock, mage, { amount: 500, overhealing: 100 }, { health: 800 })),
        after(2, auraOf(IDOL, 'APPLIED', mage, mage)),
        after(3, debuff('APPLIED', boss, mage)),
        after(4, debuff('APPLIED_DOSE', boss, mage, 2)),
        after(5, dispel(warlock, mage)),
        after(6, hit(boss, mage)),
        after(7, auraOf(WEAKNESS, 'APPLIED', warlock, boss)),
        after(8, auraOf(IDOL, 'REFRESH', mage, mage)),
        after(9, auraOf(IDOL, 'REMOVED', mage, mage)),
      ).filter(([title]) => title !== 'Frostbolt'),
    ).toEqual([
      ['Heal', 'from Morthan Duskweaver, 100 overhealing', '+400', '800 of 1,000 (80.0%)'],
      ['Ironbound (Idol of Iron)', 'from Ilvara Dawnwhisper', 'starts', ''],
      ['Sunder Armor', 'from Frost Warden', 'starts', ''],
      ['Sunder Armor', 'from Frost Warden', '2 stacks', ''],
      ['Sunder Armor', 'removed by Cleanse from Morthan Duskweaver', 'removed', ''],
      ['Curse of Frailty', 'from Morthan Duskweaver, on Frost Warden', 'starts', ''],
      ['Ironbound (Idol of Iron)', 'from Ilvara Dawnwhisper', 'renewed', ''],
      ['Ironbound (Idol of Iron)', 'from Ilvara Dawnwhisper', 'ends', ''],
    ]);
  });

  it('puts what a player lost in a death into a single row', () => {
    const rows = read(
      after(1, auraOf(BARRIER, 'APPLIED', mage, mage)),
      after(1, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(5, auraOf(BARRIER, 'REMOVED', mage, mage)),
      after(5, auraOf(GUARD, 'REMOVED', warlock, mage)),
      after(5, hit(boss, mage, { health: 0 }, { amount: 900, overkill: 100 })),
      after(5.05, death(mage)),
    );
    expect(rows.slice(2)).toEqual([
      ['Frostbolt', 'from Frost Warden, 100 overkill, covered', ...['−900', '0 of 1,000 (0.0%)']],
      ['2 effects lost', 'Barrier of Mist, Guard of Ash', '', ''],
      ['Death', 'by Frostbolt from Frost Warden', '', ''],
    ]);
  });

  it('tells an offer to come back from the return', () => {
    const rows = read(
      after(5, hit(boss, mage, { health: 0 }, { amount: 900 })),
      after(5, death(mage)),
      after(9, `SPELL_RESURRECT,${warlock},${mage},20484,"Rebirth",8`),
      after(14, cast(mage, { health: 300 })),
    );
    expect(rows.slice(2)).toEqual([
      ['Rebirth', 'from Morthan Duskweaver, which is not a return yet', 'offered', ''],
      [
        'Alive again',
        'at the latest, because this is the first event that shows some health',
        ...['', ''],
      ],
    ]);
  });

  it.each([
    ['unknown cause', []],
    [
      'killed at once by Divine Intervention from Morthan Duskweaver',
      [after(20, instakill(warlock, mage))],
    ],
  ])('does not invent a killing blow: %s', (text, events) => {
    const rows = read(...events, after(20, death(mage)));
    expect(rows.at(-1)).toEqual(['Death', text, '', '']);
  });

  it('shows health that the player lost without an event', () => {
    const rows = read(after(5, cast(mage, { health: 900 })), after(6, cast(mage, { health: 700 })));
    expect(rows).toEqual([['Unknown loss', 'the log has no event for it', '−200', '700']]);
  });

  it('gives each row an ID of its own', () => {
    const rows = describeEvents(
      after(5, hit(boss, mage, { health: 0 }, { amount: 900 })),
      after(5, death(mage)),
      // This hit also proves that the player is alive again.
      after(20, hit(boss, mage, { health: 300 })),
    );
    expect(new Set(rows.map(({ id }) => id)).size).toBe(rows.length);
    expect(rows.map(({ title }) => title)).toEqual([
      ...['Frostbolt', 'Death', 'Alive again', 'Frostbolt'],
    ]);
  });
});
