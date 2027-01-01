import { BOSS, cast, heal, hit, MAGE, unit, WARLOCK } from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import {
  auraOf,
  BARRIER,
  GUARD,
  recordSurvival,
} from '../survival-analysis/testing/invented-survival';
import { listSpells, searchSpells, type SpellRow } from './list-spells';

describe('listSpells', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
  const UNKNOWN = { name: 'Invented Blessing', auras: [7777] };

  function list(...events: string[]): SpellRow[] {
    const record = recordSurvival(events, { fighting: [] });
    const players = new Map(record.fight.players.map((player) => [player.guid, player]));
    return listSpells(record.findPlayer(MAGE), record, players);
  }

  const ALL = () =>
    list(
      after(1, auraOf(UNKNOWN, 'APPLIED', warlock, mage)),
      after(31, auraOf(UNKNOWN, 'REMOVED', warlock, mage)),
      after(2, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(2, auraOf(BARRIER, 'APPLIED', mage, mage)),
      after(5, cast(boss, {}, { spell: '20,"Slam",1' })),
      after(5, hit(boss, mage, {}, { spell: '20,"Slam",1' })),
      after(7, hit(boss, mage, {}, { spell: '20,"Slam",1' })),
      after(8, heal(mage, mage, { spell: '9007,"Potion of Moss",1' })),
    );

  it('has what the catalog knows first, and then everything else by name', () => {
    expect(ALL().map(({ name, isKnown }) => [name, isKnown])).toEqual([
      ['Barrier of Mist', true],
      ['Guard of Ash', true],
      ['Potion of Moss', true],
      ['Invented Blessing', false],
      ['Slam', false],
    ]);
  });

  it('tells what each of them does, who did it and how often', () => {
    const [barrier, guard, potion, blessing, slam] = ALL();
    expect(barrier).toMatchObject({
      text: '50% less damage taken',
      family: 'Personal cooldowns',
      providers: 'Ilvara Dawnwhisper',
      evidence: 'Confirmed in logs',
    });
    expect(guard).toMatchObject({
      providers: 'Morthan Duskweaver',
      evidence: 'From the data of the game, in no log yet',
    });
    expect(potion).toMatchObject({ amount: '1 heal', family: 'Consumables' });
    expect(blessing).toMatchObject({
      text: '',
      family: 'Not in the catalog',
      amount: '50.0% of 1:00',
      evidence: 'The site does not know what it does',
    });
    expect(slam).toMatchObject({ providers: 'Frost Warden', amount: '2 hits, 1 cast' });
  });

  it('only has what the catalog knows until the visitor looks for something', () => {
    expect(searchSpells(ALL(), ' ').map(({ name }) => name)).toEqual([
      ...['Barrier of Mist', 'Guard of Ash', 'Potion of Moss'],
    ]);
  });

  it('always has what the visitor pinned, once and before the others', () => {
    expect(searchSpells(ALL(), '', [4242, 7777, 9001]).map(({ name }) => name)).toEqual([
      ...['Spell 4242', 'Invented Blessing'],
      ...['Barrier of Mist', 'Guard of Ash', 'Potion of Moss'],
    ]);
    expect(searchSpells(ALL(), 'slam', [7777]).map(({ name }) => name)).toEqual(['Slam']);
  });

  it('finds a spell by a part of its name or by its ID', () => {
    expect(searchSpells(ALL(), 'BLESS').map(({ name }) => name)).toEqual(['Invented Blessing']);
    expect(searchSpells(ALL(), ' 20 ').map(({ name }) => name)).toEqual(['Slam']);
    // A part of an ID would find too much.
    expect(searchSpells(ALL(), '900')).toMatchObject([{ name: 'Spell 900' }]);
    expect(searchSpells(ALL(), 'Nothing of this name')).toEqual([]);
  });

  it('offers an ID that this try does not have, for the other ones', () => {
    expect(searchSpells(ALL(), '4242')).toMatchObject([
      { spellId: 4242, name: 'Spell 4242', amount: 'Not in this try', isKnown: false },
    ]);
    expect(searchSpells(ALL(), '0')).toEqual([]);
    expect(searchSpells(ALL(), '12345678901')).toEqual([]);
  });
});
