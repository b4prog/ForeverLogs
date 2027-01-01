import {
  BOSS,
  cast,
  death,
  debuff,
  heal,
  hit,
  MAGE,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import {
  auraOf,
  BARRIER,
  GUARD,
  IDOL,
  recordSurvival,
  STANCE,
  WEAKNESS,
} from '../survival-analysis/testing/invented-survival';
import { drawPin, listEffects } from './list-effects';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

function record(...events: string[]) {
  const raid = recordSurvival(events);
  const players = new Map(raid.fight.players.map((player) => [player.guid, player]));
  return { raid, players, survival: raid.findPlayer(MAGE) };
}

describe('listEffects', () => {
  function list(...events: string[]) {
    const { survival, players } = record(...events);
    return listEffects(survival, players);
  }

  it('has a group for everything that counts, and the rest apart from it', () => {
    const { groups, lasting } = list(
      after(1, auraOf(STANCE, 'APPLIED', mage, mage)),
      after(2, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(3, auraOf(BARRIER, 'APPLIED', mage, mage)),
      after(4, auraOf(IDOL, 'APPLIED', mage, mage)),
      after(5, hit(boss, mage)),
      after(6, auraOf(WEAKNESS, 'APPLIED', warlock, boss)),
      after(7, debuff('APPLIED', boss, mage)),
    );
    expect(groups.map(({ name, tracks }) => [name, ...tracks.map((track) => track.name)])).toEqual([
      ['Personal', 'Barrier of Mist'],
      ['From other players', 'Guard of Ash'],
      // The log has another name for what the item does, so the row also has that of the item.
      ['Items', 'Ironbound (Idol of Iron)'],
      ['On attackers', 'Curse of Frailty'],
      ['Risks', 'Sunder Armor'],
    ]);
    expect(groups[3]?.tracks[0]?.detail).toBe('on Frost Warden');
    expect(lasting.map(({ name, detail }) => [name, detail])).toEqual([
      ['Stance of Stone', 'personal'],
    ]);
  });

  it('draws when an effect was active, and marks what the log confirms', () => {
    const [group] = list(
      after(2, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(8, auraOf(GUARD, 'REMOVED', warlock, mage)),
      // This one is there until the end, which the log does not tell.
      after(30, auraOf(GUARD, 'APPLIED', warlock, mage)),
    ).groups;
    const [track] = group?.tracks ?? [];
    expect(track?.shapes).toEqual([
      { kind: 'active', path: 'M2000,100V0H8000V100ZM30000,100V0H60000V100Z' },
      { kind: 'edge', path: 'M2000,100V0M8000,100V0M30000,100V0' },
      { kind: 'use', path: '' },
    ]);
    expect(track?.figure).toBe('60.0%');
    expect(track?.summary).toBe('0:02 to 0:08, 0:30 to 1:00');
    expect(track?.read(5000, 0)).toBe('from Morthan Duskweaver, 0:02.000 to 0:08.000');
    expect(track?.read(40_000, 0)).toBe(
      'from Morthan Duskweaver, 0:30.000 to the end of the fight',
    );
    expect(track?.read(20_000, 0)).toBeUndefined();
  });

  it('is higher with more stacks, and tells how many there are', () => {
    const { groups } = list(
      after(2, debuff('APPLIED', boss, mage)),
      after(4, debuff('APPLIED_DOSE', boss, mage, 2)),
      after(6, debuff('REMOVED', boss, mage)),
    );
    const [track] = groups[0]?.tracks ?? [];
    expect(track?.shapes[0]).toEqual({
      kind: 'risk',
      path: 'M2000,100V35H4000V100ZM4000,100V0H6000V100Z',
    });
    expect(track?.read(3000, 0)).toBe('from Frost Warden, 0:02.000 to 0:06.000, 1 stack');
    expect(track?.read(5000, 0)).toBe('from Frost Warden, 0:02.000 to 0:06.000, 2 stacks');
  });

  it('has a mark for what does not last, and counts it', () => {
    const potion = { spell: '9007,"Potion of Moss",1' };
    const { groups } = list(
      after(3, cast(mage, {}, potion)),
      after(3, heal(mage, mage, { ...potion, amount: 400 })),
      after(20, cast(warlock, {}, { spell: '9008,"Rallying Song",1' })),
    );
    const [rally, consumable] = groups.map(({ tracks: [track] }) => track);
    expect(consumable?.shapes[2]).toEqual({ kind: 'use', path: 'M3000,100V0' });
    expect(consumable?.figure).toBe('1×');
    expect(consumable?.read(3010, 20)).toBe('0:03.000 400 healed, from Ilvara Dawnwhisper');
    // The log never has the effect of this spell on anybody.
    expect(rally?.read(20_000, 20)).toBe(
      '0:20.000 used, from Morthan Duskweaver, and the log does not tell who was in range',
    );
  });

  it('has nothing for a player without any effect', () => {
    expect(list(after(5, hit(boss, mage)))).toEqual({ groups: [], lasting: [] });
  });
});

describe('drawPin', () => {
  function draw(spellId: number, ...events: string[]) {
    const { raid, survival, players } = record(...events);
    return drawPin(spellId, survival, raid, players);
  }

  it('shows an effect that the catalog does not have, without calling it protection', () => {
    const unknown = { name: 'Invented Blessing', auras: [7777] };
    const track = draw(
      7777,
      after(5, auraOf(unknown, 'APPLIED', warlock, mage)),
      after(20, auraOf(unknown, 'REMOVED', warlock, mage)),
    );
    expect(track).toMatchObject({ name: 'Invented Blessing', detail: 'ID 7777', figure: '25.0%' });
    expect(track.shapes[0]).toEqual({ kind: 'pinned', path: 'M5000,100V0H20000V100Z' });
    expect(track.read(10_000, 0)).toBe('from Morthan Duskweaver, 0:05.000 to 0:20.000');
  });

  it('looks the same for an effect that the catalog has', () => {
    const track = draw(9002, after(5, auraOf(GUARD, 'APPLIED', warlock, mage)));
    expect(track.shapes[0]?.kind).toBe('pinned');
  });

  it('has the hits, the heals and the casts of a spell', () => {
    const track = draw(
      20,
      after(4, cast(boss, {}, { spell: '20,"Slam",1' })),
      after(5, hit(boss, mage, {}, { spell: '20,"Slam",1', amount: 300 })),
    );
    expect(track).toMatchObject({ name: 'Slam', figure: '2×' });
    expect(track.read(4010, 50)).toBe('0:04.000 cast by Frost Warden');
    expect(track.read(5010, 50)).toBe('0:05.000 300 damage');
  });

  it('says that a spell is not in this try', () => {
    expect(draw(4242)).toMatchObject({
      ...{ name: 'Spell 4242', detail: 'not in this try', figure: '0×', summary: 'Nothing' },
    });
  });

  it('ends with the death of the player', () => {
    const track = draw(
      9002,
      after(5, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(20, death(mage)),
    );
    expect(track.figure).toBe('75.0%');
    expect(track.read(10_000, 0)).toBe('from Morthan Duskweaver, 0:05.000 to the death');
  });
});
