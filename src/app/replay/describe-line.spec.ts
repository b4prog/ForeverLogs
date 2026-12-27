import type { HealthChange } from '../combat-log/find-deaths';
import { BOSS } from '../combat-log/testing/invented-log';
import { inventSpell } from '../combat-log/testing/invented-spell';
import type { MechanicLine } from '../mechanics/find-journal';
import { NO_SPELL } from '../spell-icon/no-spell';
import { describeLine } from './describe-line';

describe('describeLine', () => {
  /** The GUIDs are as short as the names, so that a test is easy to read. */
  const NAMES = ['Arvendel', 'Bram', 'Corwin', 'Dorian'];
  const PLAYERS = new Map(NAMES.map((name) => [name, { guid: name, name }]));
  const BOMB = inventSpell('Frost Bomb');

  /** What the line of a mechanic says about these players. */
  function tell(players: Partial<MechanicLine>): string[] {
    const nobody = { carriers: [], hit: [], interruptedBy: [], killed: [], diedWithIt: [] };
    const mechanic = { name: 'Bomb' };
    const line = { kind: 'mechanic' as const, time: 0, mechanic, spell: BOMB, ...nobody };
    const { spellId, title, detail, cost } = describeLine({ ...line, ...players }, PLAYERS);
    expect([spellId, title]).toEqual([BOMB.id, 'Frost Bomb']);
    return [detail, cost];
  }

  function change(fields: Partial<HealthChange>): HealthChange {
    return { kind: 'damage', time: 0, amount: 1000, ...fields } as HealthChange;
  }

  it('has only the name of a mechanic that did nothing to anybody', () => {
    expect(tell({})).toEqual(['', '']);
  });

  it('tells who got it, whom it hit and who stopped it', () => {
    expect(tell({ carriers: ['Bram'] })).toEqual(['on Bram', '']);
    expect(tell({ hit: ['Bram', 'Arvendel'] })).toEqual(['hit Bram and Arvendel', '']);
    expect(tell({ carriers: ['Bram'], hit: ['Corwin'] })).toEqual(['on Bram, hit Corwin', '']);
    expect(tell({ hit: ['Dorian'], interruptedBy: ['Bram'] })).toEqual([
      'hit Dorian, interrupted by Bram',
      '',
    ]);
  });

  it('only counts more than three players', () => {
    expect(tell({ carriers: NAMES.slice(0, 3), hit: NAMES, killed: NAMES })).toEqual([
      'on Arvendel, Bram and Corwin, hit 4 players',
      'killed 4 players',
    ]);
    // One of them came back and died again.
    expect(tell({ killed: [...NAMES, 'Bram'] })).toEqual(['', 'killed 4 players']);
  });

  it('tells whom it killed, and who only died with it', () => {
    expect(tell({ killed: ['Bram'] })).toEqual(['', 'killed Bram']);
    expect(tell({ diedWithIt: ['Bram', 'Corwin'] })).toEqual(['', 'Bram and Corwin died with it']);
    expect(tell({ killed: ['Bram', 'Dorian'], diedWithIt: ['Corwin'] })).toEqual([
      '',
      'killed Bram and Dorian, and Corwin died with it',
    ]);
  });

  it('tells how often somebody died who came back', () => {
    expect(tell({ killed: ['Bram', 'Corwin', 'Bram'] })).toEqual([
      '',
      'killed Bram (2 times) and Corwin',
    ]);
  });

  it('has a player without a name', () => {
    expect(tell({ carriers: ['Elowen'] })).toEqual(['on Unknown player', '']);
  });

  it('has the killing blow of a death without a mechanic', () => {
    const source = { guid: BOSS, name: 'Frost Warden', flags: 0xa48, raidFlags: 0 };
    const tellDeath = (fields: Partial<HealthChange>) =>
      describeLine(
        { kind: 'death', time: 0, killingBlow: change(fields), killed: ['Bram', 'Corwin'] },
        PLAYERS,
      );
    expect(tellDeath({ source, spell: BOMB })).toEqual({
      spellId: BOMB.id,
      title: 'Frost Bomb from Frost Warden',
      detail: '',
      cost: 'killed Bram and Corwin',
    });
    expect(tellDeath({ source })).toMatchObject({
      spellId: NO_SPELL,
      title: 'Melee from Frost Warden',
    });
    expect(tellDeath({ kind: 'unknown' })).toMatchObject({
      spellId: NO_SPELL,
      title: 'Unknown cause',
    });
  });
});
