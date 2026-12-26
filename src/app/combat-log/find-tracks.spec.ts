import { findTracks } from './find-tracks';
import {
  at,
  BOSS,
  cast,
  death,
  heal,
  hit,
  IMP,
  KILL,
  MAGE,
  melee,
  OTHER_BOSS,
  START,
  unit,
  WARLOCK,
  WOLF,
} from './testing/invented-log';
import { readFight } from './testing/read-fight';
import type { Track } from './track';

describe('findTracks', () => {
  const [mage, warlock, boss, imp] = [unit(MAGE), unit(WARLOCK), unit(BOSS), unit(IMP)];

  /** The raid hurts an imp, which is no boss. */
  const hitImp = (changes = {}) => hit(mage, imp, { level: 62, ...changes });

  /** Follows everybody in a fight of 60 seconds. */
  function find(...events: string[]): Track[] {
    return findTracks(readFight(at(100, START), ...events, at(160, KILL)).fight);
  }

  /** The start, the end and the number of samples of each life. A cross marks a death. */
  function describeLives(tracks: Track[], guid: string): string[] | undefined {
    return tracks
      .find((track) => track.guid === guid)
      ?.lives.map(({ start, end, hasDied, samples }) => {
        const times = [start, end].map((time) => (time / 1000).toString()).join(' to ');
        return `${times}${hasDied ? ' †' : ''}, ${samples.length.toString()}`;
      });
  }

  it('has everything that the log tells about a player', () => {
    const [first, ...others] = find(
      at(101, cast(mage, { x: 10, y: -20.5, facing: 1.5, health: 700 })),
      at(102.5, hit(boss, mage, { x: 11, y: -20, facing: 1.25, health: 500 })),
      at(104, melee(mage, boss)),
    );
    expect(first).toEqual({
      guid: MAGE,
      name: 'Ilvara-Dawnwhisper-Normal-EU',
      role: 'player',
      lives: [
        {
          start: 0,
          end: 60_000,
          hasDied: false,
          samples: [
            { time: 1000, x: 10, y: -20.5, facing: 1.5, health: 700, maxHealth: 1000 },
            { time: 2500, x: 11, y: -20, facing: 1.25, health: 500, maxHealth: 1000 },
            { time: 4000, x: 1, y: 2, facing: 3, health: 900, maxHealth: 1000 },
          ],
        },
      ],
    });
    expect(others).toEqual([]);
  });

  it('has every player of the raid, also without a place', () => {
    const tracks = find(at(101, cast(mage)), at(102, hit(warlock, boss)));
    expect(tracks.map(({ guid, role }) => [guid, role])).toEqual([
      [MAGE, 'player'],
      [WARLOCK, 'player'],
      [BOSS, 'boss'],
    ]);
    expect(describeLives(tracks, WARLOCK)).toEqual(['0 to 60, 0']);
  });

  it('keeps the last of several events at the same time', () => {
    const [track] = find(
      at(101, cast(mage, { x: 10, health: 700 })),
      at(101, hit(boss, mage, { x: 10.5, health: 300 })),
    );
    expect(track?.lives[0]?.samples).toMatchObject([{ time: 1000, x: 10.5, health: 300 }]);
  });

  it('tells bosses, other enemies and friends apart', () => {
    const friend = unit(OTHER_BOSS, '0xa18');
    const tracks = find(
      at(101, hit(mage, boss)),
      at(102, hitImp({ level: 2 })),
      at(103, heal(mage, friend)),
    );
    expect(tracks.slice(1)).toMatchObject([
      { guid: BOSS, name: 'Frost Warden', role: 'boss' },
      { guid: IMP, name: 'Imp', role: 'add' },
      { guid: OTHER_BOSS, name: 'Ice Queen', role: 'friend' },
    ]);
  });

  it('follows every creature of a kind that the raid fought, from its first event on', () => {
    const secondImp = IMP.replace('5E71', '5E99');
    const tracks = find(at(112, cast(unit(secondImp), { level: 62 })), at(115, hitImp()));
    expect(describeLives(tracks, secondImp)).toEqual(['12 to 12, 1']);
    expect(describeLives(tracks, IMP)).toEqual(['15 to 15, 1']);
  });

  it.each([
    ['a pet of a player', hit(mage, unit(WOLF, '0x1112'), { owner: MAGE })],
    ['a totem of a player', hit(boss, unit(IMP, '0x2112'), { owner: MAGE })],
    ['a totem that the raid heals', heal(mage, unit(IMP, '0x2112'), {}, { owner: MAGE })],
    ['a creature that only does something itself', cast(imp, { level: 62 })],
    ['a creature that only enemies hurt', hit(boss, imp, { level: 62 })],
    ['a critter', hitImp({ level: 1 })],
  ])('leaves out %s', (_, event) => {
    const tracks = find(at(101, hit(mage, boss)), at(102, event));
    expect(tracks.map(({ guid }) => guid)).toEqual([MAGE, BOSS]);
  });

  it('does not take the pet of a player for an enemy of the same kind', () => {
    const wildWolf = WOLF.replace('Pet', 'Creature');
    const tracks = find(
      at(101, hit(mage, unit(wildWolf), { level: 62 })),
      at(102, hit(unit(wildWolf), unit(WOLF, '0x1112'), { owner: MAGE, level: 60 })),
    );
    expect(tracks.map(({ guid }) => guid)).toEqual([MAGE, wildWolf]);
  });

  it.each([
    ['was there at the pull if the log shows it soon', 10, '0 to 60, 1'],
    ['joins the fight later', 10.001, '10.001 to 60, 1'],
  ])('knows that a boss %s', (_, seconds, life) => {
    const tracks = find(at(100 + seconds, hit(mage, boss)));
    expect(describeLives(tracks, BOSS)).toEqual([life]);
  });

  it('does not know whether an add was there before', () => {
    const tracks = find(at(101, hitImp()), at(150, hitImp()));
    expect(describeLives(tracks, IMP)).toEqual(['1 to 60, 2']);
  });

  it.each([
    ['disappears if the log has nothing about it at the end', 140, '1 to 40, 2'],
    ['stays if it was there in the last 20 seconds', 140.001, '1 to 60, 2'],
  ])('knows that an add %s', (_, seconds, life) => {
    const tracks = find(at(101, hitImp()), at(seconds, hitImp()));
    expect(describeLives(tracks, IMP)).toEqual([life]);
  });

  it('keeps bosses and players until the end', () => {
    const tracks = find(at(101, hit(mage, boss)), at(102, cast(mage)));
    expect(describeLives(tracks, BOSS)).toEqual(['0 to 60, 1']);
    expect(describeLives(tracks, MAGE)).toEqual(['0 to 60, 1']);
  });

  it('ends the life of a creature, which never comes back', () => {
    const tracks = find(
      at(101, hitImp()),
      at(105, hitImp({ health: 0 })),
      at(105.1, death(imp)),
      at(106, hitImp({ health: 0 })),
      at(107, hitImp({ health: 500 })),
    );
    expect(describeLives(tracks, IMP)).toEqual(['1 to 5.1 †, 2']);
  });

  it('knows when a dead player comes back to life', () => {
    const tracks = find(
      at(101, cast(mage)),
      at(110, hit(boss, mage, { health: 0 })),
      at(110, death(mage)),
      at(111, hit(boss, mage, { health: 0 })),
      at(130, cast(mage, { health: 300 })),
      at(131, cast(mage, { health: 400 })),
      at(150, death(mage)),
    );
    expect(describeLives(tracks, MAGE)).toEqual(['0 to 10 †, 2', '30 to 50 †, 2']);
  });

  it('knows when a player comes back to life just after the pull', () => {
    const tracks = find(
      at(101, cast(mage)),
      at(103, death(mage)),
      at(108, cast(mage, { health: 300 })),
    );
    expect(describeLives(tracks, MAGE)).toEqual(['0 to 3 †, 1', '8 to 60, 1']);
  });

  it('keeps a player dead who dies again without a sign of life in between', () => {
    const tracks = find(at(101, cast(mage)), at(110, death(mage)), at(120, death(mage)));
    expect(describeLives(tracks, MAGE)).toEqual(['0 to 10 †, 1']);
  });

  it('does not take a feigned death for a real one', () => {
    const tracks = find(at(101, cast(mage)), at(110, death(mage, { feigned: true })));
    expect(describeLives(tracks, MAGE)).toEqual(['0 to 60, 1']);
  });

  it('does not show a creature that was dead from the start', () => {
    const tracks = find(at(101, hitImp({ health: 0 })));
    expect(describeLives(tracks, IMP)).toEqual([]);
  });

  it('counts a death just after the end of the fight as at the end', () => {
    const { fight } = readFight(
      at(100, START),
      at(101, hit(mage, boss)),
      at(160, KILL),
      at(160.05, death(boss)),
      at(170, cast(mage)),
    );
    expect(describeLives(findTracks(fight), BOSS)).toEqual(['0 to 60 †, 1']);
  });
});
