import { findTracks } from './find-tracks';
import {
  absorb,
  at,
  aura,
  BOSS,
  cast,
  combatantInfo,
  death,
  heal,
  hit,
  IMP,
  KILL,
  MAGE,
  melee,
  meleeLanded,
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

  /** Turns a hit into the damage of a poison, which goes on by itself. */
  const poison = (event: string) => event.replace('SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE');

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
            { time: 0, x: 10, y: -20.5, facing: 1.5, health: 700, maxHealth: 1000 },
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
    expect(track?.lives[0]?.samples).toMatchObject([
      { time: 0, x: 10, health: 700 },
      { time: 1000, x: 10.5, health: 300 },
    ]);
  });

  it.each([
    ['a hit', hit(boss, mage, { health: 500 }, { amount: 300 })],
    ['a deadly hit', hit(boss, mage, { health: 0 }, { amount: 2000, overkill: 1200 })],
    ['a heal', heal(warlock, mage, { amount: 300, overhealing: 100 }, { health: 1000 })],
    ['a cast', cast(mage, { health: 800 })],
  ])('has the health from before the first event until then, such as before %s', (_, event) => {
    const track = find(at(105, event)).find(({ guid }) => guid === MAGE);
    const [first, ...others] = track?.lives[0]?.samples ?? [];
    expect(first).toEqual({ time: 0, x: 1, y: 2, facing: 3, health: 800, maxHealth: 1000 });
    expect(others.map(({ time }) => time)).toEqual([5000]);
  });

  it('only has what the log tells about the very moment of the pull', () => {
    const [track] = find(at(100, hit(boss, mage, { health: 500 }, { amount: 300 })));
    expect(track?.lives[0]?.samples).toMatchObject([{ time: 0, health: 500 }]);
  });

  describe('before the first event of a player', () => {
    /** The log shows five players in the first second, all around the place at 10, 20. */
    const raid = [11, 13, 10, 7, 9].map((x, index) => {
      const player = unit(`Player-5001-0000000${index.toString()}`);
      return at(100 + index / 10, cast(player, { x, y: 20 }));
    });
    /** The nearer one of the two bosses is ahead of the raid, and the other one far behind it. */
    const pull = [
      ...raid,
      at(101, hit(mage, boss, { x: 100, y: 140 })),
      at(101, hit(mage, unit(OTHER_BOSS), { x: 10, y: -300 })),
    ];

    /** What a unit is like at the pull. */
    function findStart(guid: string, ...events: string[]) {
      return find(...events).find((track) => track.guid === guid)?.lives[0]?.samples[0];
    }

    it.each([
      ['5 seconds', 105, { x: 49, y: 72 }],
      ['10 seconds', 110, { x: 28, y: 44 }],
      ['20 seconds, but not from the very middle of it', 120, { x: 19, y: 32 }],
    ])('lets the player run there from where the raid was, such as in %s', (_, seconds, place) => {
      const event = cast(warlock, { x: 70, y: 100, health: 700 });
      const start = findStart(WARLOCK, ...pull, at(seconds, event));
      expect(start).toMatchObject({ time: 0, health: 700 });
      expect(start?.x).toBeCloseTo(place.x);
      expect(start?.y).toBeCloseTo(place.y);
    });

    it('does not mind where the raid is later, or who comes back to life', () => {
      const few = [...pull.slice(0, 3), at(101, cast(mage, { x: 6, y: 20 })), ...pull.slice(5)];
      const events = [
        at(103, death(mage)),
        at(108, cast(mage, { x: 70, y: 500 })),
        at(110, cast(warlock, { x: 70, y: 100 })),
        at(120, cast(unit('Player-5001-00000009'), { x: 70, y: 500 })),
      ];
      const start = findStart(WARLOCK, ...few, ...events);
      expect(start).toEqual(findStart(WARLOCK, ...few, ...events.slice(2, 3)));
      expect(start?.y).toBeLessThan(100);
    });

    const run = cast(warlock, { x: 70, y: 100 });

    it.each([
      ['it is there at the very moment of the pull', [at(100, run), ...pull]],
      [
        'it is farther away from the boss than the raid',
        [...raid, at(101, hit(mage, boss, { x: -80, y: -100 })), at(105, run)],
      ],
      [
        'the log shows no boss, but only a friend',
        [
          ...raid,
          at(101, heal(mage, unit(OTHER_BOSS, '0xa18'), {}, { x: 100, y: 140 })),
          at(105, run),
        ],
      ],
      [
        'the boss joins the fight later',
        [...raid, at(105, run), at(111, hit(mage, boss, { x: 100, y: 140 }))],
      ],
    ])('leaves the player there if %s', (_, events) => {
      expect(findStart(WARLOCK, ...events)).toMatchObject({ time: 0, x: 70, y: 100 });
    });

    it('leaves a boss there', () => {
      expect(findStart(BOSS, ...pull)).toMatchObject({ time: 0, x: 100, y: 140 });
    });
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
    ['was there at the pull if the log shows it soon', 10, '0 to 60, 2'],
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

  it.each([
    ['is hit', melee(mage, imp)],
    ['hits', meleeLanded(imp, mage)],
    ['hits with a spell', hit(imp, mage)],
    ['is the target of a cast', cast(mage, {}, { target: imp })],
  ])('knows that an add is still there if it %s without its own state', (_, event) => {
    const tracks = find(at(101, hitImp()), at(120, event));
    expect(describeLives(tracks, IMP)).toEqual(['1 to 20, 1']);
    const later = find(at(101, hitImp()), at(120, event), at(141, event));
    expect(describeLives(later, IMP)).toEqual(['1 to 60, 1']);
  });

  it.each([
    ['an aura of it ends', aura('REMOVED', imp, mage)],
    ['an aura on it ends', aura('REMOVED', mage, imp)],
    ['its poison goes on', poison(hit(imp, mage))],
    ['a shield absorbs something of it', absorb(imp, mage, mage, 100)],
  ])('does not take an add for present because %s', (_, event) => {
    const tracks = find(at(101, hitImp()), at(120, event), at(150, event));
    expect(describeLives(tracks, IMP)).toEqual(['1 to 1, 1']);
  });

  it('knows that an add is still there if a poison hurts it', () => {
    const tracks = find(at(101, hitImp()), at(120, poison(hitImp())));
    expect(describeLives(tracks, IMP)).toEqual(['1 to 20, 2']);
  });

  it('keeps bosses and players until the end', () => {
    const tracks = find(at(101, hit(mage, boss)), at(102, cast(mage)));
    expect(describeLives(tracks, BOSS)).toEqual(['0 to 60, 2']);
    expect(describeLives(tracks, MAGE)).toEqual(['0 to 60, 2']);
  });

  it('ends the life of a creature, which never comes back', () => {
    const tracks = find(
      at(101, hitImp()),
      at(105.1, death(imp)),
      at(106, hitImp({ health: 0 })),
      at(107, hitImp({ health: 500 })),
    );
    expect(describeLives(tracks, IMP)).toEqual(['1 to 5.1 †, 1']);
  });

  it('knows that an add is dead without any health, also if the log does not tell it', () => {
    const tracks = find(
      at(101, hitImp()),
      at(145, hitImp({ health: 0 })),
      at(146, hitImp({ health: 0 })),
    );
    expect(describeLives(tracks, IMP)).toEqual(['1 to 45 †, 2']);
  });

  it('does not take a boss for dead before the log tells it', () => {
    const tracks = find(
      at(101, hit(mage, boss)),
      at(105, hit(mage, boss, { health: 0 })),
      at(110, hit(mage, boss, { health: 500 })),
      at(120, death(boss)),
    );
    expect(describeLives(tracks, BOSS)).toEqual(['0 to 20 †, 4']);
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
    expect(describeLives(tracks, MAGE)).toEqual(['0 to 10 †, 3', '30 to 50 †, 2']);
  });

  it('knows when a player comes back to life just after the pull', () => {
    const tracks = find(
      at(101, cast(mage)),
      at(103, death(mage)),
      at(108, cast(mage, { health: 300 })),
    );
    expect(describeLives(tracks, MAGE)).toEqual(['0 to 3 †, 2', '8 to 60, 1']);
  });

  it.each([
    ['a spell', hit(boss, mage, { x: 10, health: 0 }, { amount: 2000, overkill: 1200 })],
    [
      'a melee hit',
      meleeLanded(boss, mage, { amount: 2000, overkill: 1200 }, { x: 10, health: 0 }),
    ],
  ])('knows that a player came back to life if %s kills them again', (_, blow) => {
    const tracks = find(
      at(101, cast(mage)),
      at(110, death(mage)),
      at(130, blow),
      at(130.5, death(mage)),
    );
    expect(describeLives(tracks, MAGE)).toEqual(['0 to 10 †, 2', '30 to 30.5 †, 1']);
    const [, life] = tracks.find(({ guid }) => guid === MAGE)?.lives ?? [];
    expect(life?.samples).toMatchObject([{ time: 30_000, x: 10, health: 0 }]);
  });

  it('keeps a priest dead who goes on as a spirit, until they really come back', () => {
    const PRIEST = 'Player-5001-0B0B0B0B';
    const priest = unit(PRIEST);
    const spirit = cast(priest, { x: 30, health: 1000, power: '0,500,500,0' });
    const lines = [
      at(100, combatantInfo(PRIEST, 1487)),
      at(101, cast(priest)),
      at(110, death(priest)),
      at(112, spirit),
      at(124.9, spirit),
    ];
    expect(describeLives(find(...lines), PRIEST)).toEqual(['0 to 10 †, 2']);
    const back = cast(priest, { health: 300, power: '0,200,500,0' });
    expect(describeLives(find(...lines, at(125, death(priest)), at(130, back)), PRIEST)).toEqual([
      '0 to 10 †, 2',
      '30 to 60, 1',
    ]);
    expect(describeLives(find(...lines, at(127, spirit)), PRIEST)).toEqual([
      '0 to 10 †, 2',
      '27 to 60, 1',
    ]);
  });

  it('shows at once that anybody else is back, also with all their health and mana', () => {
    const lines = [
      at(100, combatantInfo(MAGE, 1482)),
      at(101, cast(mage)),
      at(110, death(mage)),
      at(112, cast(mage, { health: 1000, power: '0,500,500,0' })),
    ];
    expect(describeLives(find(...lines), MAGE)).toEqual(['0 to 10 †, 2', '12 to 60, 1']);
  });

  it.each([
    ['anything in between', cast(warlock)],
    ['any health that a hit could take', hit(boss, mage, { health: 0 }, { amount: 2000 })],
    ['any health, whatever they killed', melee(mage, boss, { overkill: 1200 }, { health: 0 })],
  ])('keeps a player dead who dies again without %s', (_, event) => {
    const tracks = find(
      at(101, cast(mage)),
      at(110, death(mage)),
      at(115, event),
      at(120, death(mage)),
    );
    expect(describeLives(tracks, MAGE)).toEqual(['0 to 10 †, 2']);
  });

  it('does not take a feigned death for a real one', () => {
    const tracks = find(at(101, cast(mage)), at(110, death(mage, { feigned: true })));
    expect(describeLives(tracks, MAGE)).toEqual(['0 to 60, 2']);
  });

  it.each([
    ['was dead from the start', hitImp({ health: 0 })],
    ['dies from the first hit', hit(mage, imp, { level: 62, health: 0 }, { overkill: 50 })],
  ])('does not show a creature that %s', (_, event) => {
    expect(describeLives(find(at(101, event)), IMP)).toEqual([]);
  });

  it('counts a death just after the end of the fight as at the end', () => {
    const { fight } = readFight(
      at(100, START),
      at(101, hit(mage, boss)),
      at(160, KILL),
      at(160.05, death(boss)),
      at(170, cast(mage)),
    );
    expect(describeLives(findTracks(fight), BOSS)).toEqual(['0 to 60 †, 2']);
  });

  it.each([
    ['mana', '0,1300,5200,300', { kind: 'mana', part: 1000 / 5200 }],
    ['rage', '1,250,1000,0', { kind: 'rage', part: 0.25 }],
    ['energy, and not the combo points', '3|4,60|5,100|5,35|5', { kind: 'energy', part: 0.25 }],
    ['nothing if it has none', '1,0,0,0', undefined],
    ['at most all of it', '0,120,100,0', { kind: 'mana', part: 1 }],
  ])('has the resource of a unit: %s', (_, power, resource) => {
    const tracks = findTracks(
      readFight(at(100, START), at(101, cast(unit(MAGE), { power })), at(160, KILL)).fight,
    );
    const samples = tracks.find(({ guid }) => guid === MAGE)?.lives[0]?.samples;
    expect(samples?.map((sample) => sample.resource)).toEqual([resource, resource]);
  });

  it('keeps the resource while a cast costs something else, such as health or combo points', () => {
    const powers = ['0,500,1000,0', '-2,900,1000,300', '4,5,5,5'];
    const lines = powers.map((power, index) => at(101 + index, cast(unit(MAGE), { power })));
    const { fight } = readFight(at(100, START), ...lines, at(160, KILL));
    const samples = findTracks(fight).find(({ guid }) => guid === MAGE)?.lives[0]?.samples;
    expect(samples?.map(({ resource }) => resource?.part)).toEqual([0.5, 0.5, 0.5, 0.5]);
  });
});
