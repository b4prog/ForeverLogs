import type { KnownBoss, Mechanic, PhaseStart, Signal } from '../mechanic';
import { describeBosses } from './describe-bosses';

const FILE = '../src/app/mechanics/frost-keep/frost-warden.ts';
const DEBUFF: Signal = { kind: 'aura', on: 'player', spells: [901] };
const AURA: Signal = { kind: 'aura', on: 'enemy', spells: [901, 902, 903] };
const CAST: Signal = { kind: 'cast', spells: [901] };
const POOL: Signal = { kind: 'pool', leftBy: 'aura', spells: [901, 902] };

describe('describeBosses', () => {
  function describeBoss(changes: Partial<KnownBoss>): string {
    const boss = { name: 'Frost Warden', mechanics: [], ...changes };
    return describeBosses([
      { name: 'Frost Keep', bosses: [{ encounterId: 4001, boss, file: FILE }] },
    ]);
  }

  /** Finds the cells of each row of the first table whose first column has this title. */
  function readTable(text: string, title: string): string[][] {
    const table = text.split('\n\n').find((part) => part.startsWith(`| ${title} |`));
    const rows = table?.split('\n').slice(2) ?? [];
    return rows.map((row) => row.slice(2, -2).split(' | '));
  }

  /** What the list has about a mechanic. */
  function describeMechanic(changes: Partial<Mechanic>) {
    const text = describeBoss({ mechanics: [{ name: 'Blizzard', ...changes }] });
    const [row = []] = readTable(text, 'Mechanic');
    const [name, signal, hits, tankBusters, avoidableBy, drawing] = row;
    return { name, signal, hits, tankBusters, avoidableBy, drawing };
  }

  it('has a chapter for each raid and each boss, in their order', () => {
    const bosses = ['Frost Warden', 'Yeti'].map((name, index) => {
      return { encounterId: 4001 + index, boss: { name, mechanics: [] }, file: FILE };
    });
    const text = describeBosses([
      { name: 'Frost Keep', bosses },
      { name: 'Ice Cave', bosses: bosses.slice(1) },
    ]);
    expect(text.match(/^#.*$/gm)).toEqual([
      '# What ForeverLogs knows about each boss',
      '## How to read the tables',
      '## Frost Keep',
      '### Frost Warden',
      '### Yeti',
      '## Ice Cave',
      '### Yeti',
    ]);
  });

  it('counts what the site knows about each boss, and tells which ones wait for a log', () => {
    const areas = [
      { kind: 'circle', radius: 5 },
      { kind: 'cone', angle: 30, reach: 20 },
    ] as const;
    const boss: KnownBoss = {
      name: "Al'Dorn, Warden of Ice",
      mechanics: [
        { name: 'Blizzard', signal: CAST, areas },
        { name: 'Avalanche', signal: CAST, areas: areas.slice(1) },
        { name: 'Hail', hits: [911] },
      ],
      phases: [
        { name: 'Ice' },
        { name: 'Water', start: { kind: 'cast', spell: 905 } },
        { name: 'Ice', start: { kind: 'cast', spell: 906 } },
      ],
    };
    const yeti = { name: 'Yeti', mechanics: [{ name: 'Hail', hits: [911] }], isFromGuides: true };
    const text = describeBosses([
      { name: 'Frost Keep', bosses: [{ encounterId: 4001, boss, file: FILE }] },
      { name: 'Ice Cave', bosses: [{ encounterId: 4002, boss: yeti, file: FILE }] },
    ]);
    expect(readTable(text, 'Raid')).toEqual([
      [
        ...['Frost Keep', "[Al'Dorn, Warden of Ice](#aldorn-warden-of-ice)"],
        ...['4001', '3', '3', '2', 'Yes'],
      ],
      ['Ice Cave', '[Yeti](#yeti)', '4002', '1', '0', '0', '**Not yet**'],
    ]);
  });

  it('links to the file of a boss, and tells if no log has confirmed the boss', () => {
    const source = `Encounter 4001, from [frost-warden.ts](${FILE}).`;
    const warning = 'No log has confirmed it yet.';
    expect(describeBoss({}).split('\n')).toContain(source);
    expect(describeBoss({ isFromGuides: true }).split('\n')).toContain(`${source} ${warning}`);
  });

  it('links a mechanic to the spell that has its name', () => {
    const page = 'https://www.wowhead.com/forever/spell=';
    expect(describeMechanic({ signal: CAST, hits: [911] }).name).toBe(`[Blizzard](${page}901)`);
    expect(describeMechanic({ hits: [911, 912] }).name).toBe(`[Blizzard](${page}911)`);
    expect(describeMechanic({ signal: POOL, hits: [911] }).name).toBe(`[Blizzard](${page}911)`);
    expect(describeMechanic({ signal: POOL }).name).toBe(`[Blizzard](${page}901)`);
    expect(describeMechanic({}).name).toBe('Blizzard');
  });

  it.each<[string, Signal | undefined]>([
    ['Debuff 901', DEBUFF],
    ['Aura 901, 902 or 903 of an enemy', AURA],
    ['Aura 901 on the ground', { kind: 'ground', spells: [901] }],
    ['Where debuff 901 or 902 ends', POOL],
    [
      'Where an enemy casts 901, active after 1.5 s, gone when it takes debuff 902 away',
      { kind: 'pool', leftBy: 'cast', spells: [901], delay: 1500, clears: 902 },
    ],
    ['Cast 901', CAST],
    ['Cast 901 at a player, goes on for 10 s', { ...CAST, on: 'player', lasts: 10_000 }],
    ['Cast 901, takes 15 s', { ...CAST, castTime: 15_000 }],
    ['Only its hits', undefined],
  ])('tells how the log has a mechanic: %s', (text, signal) => {
    expect(describeMechanic({ signal }).signal).toBe(text);
  });

  it('shortens the IDs of the hits that follow each other', () => {
    expect(describeMechanic({ hits: [906, 901, 910, 902, 903, 905] }).hits).toBe(
      '901 to 903, 905, 906, 910',
    );
    expect(describeMechanic({}).hits).toBe('');
  });

  it('tells which hits are tank busters', () => {
    expect(describeMechanic({ hits: [901, 902], tankBusters: [902] }).tankBusters).toBe('902');
    expect(describeMechanic({ hits: [901] }).tankBusters).toBe('');
  });

  it('tells who can avoid the hits', () => {
    expect(describeMechanic({ avoidableBy: 'all' }).avoidableBy).toBe('Everybody');
    expect(describeMechanic({ avoidableBy: 'others' }).avoidableBy).toBe(
      "Everybody but the enemy's target",
    );
    expect(describeMechanic({ hits: [911] }).avoidableBy).toBe('');
  });

  it.each<[string, Partial<Mechanic>]>([
    ['Only in the journal', { signal: CAST, hits: [911] }],
    ['Who gets hit', { hits: [911], avoidableBy: 'others' }],
    ['Who carries it', { signal: { ...CAST, on: 'player' }, hits: [911] }],
    ['Who carries it<br>Line to the enemy', { signal: DEBUFF, hasLink: true }],
    [
      'Cone of 40 yards in front of the enemy, 30° to each side<br>Who gets hit',
      { signal: CAST, hits: [911], areas: [{ kind: 'cone', angle: 30, reach: 40 }] },
    ],
    [
      'Cone of 30 yards behind the enemy, 70° to each side<br>Who gets hit',
      {
        signal: CAST,
        hits: [911],
        areas: [{ kind: 'cone', angle: 70, reach: 30, isBehind: true }],
      },
    ],
    [
      'Circle with a radius of 12 yards around where its target is when the cast ends<br>Who gets hit',
      { signal: CAST, hits: [911], areas: [{ kind: 'circle', radius: 12, around: 'target' }] },
    ],
    [
      'Circle with a radius of 9.5 yards around the enemy<br>Who gets hit',
      { signal: AURA, hits: [911], areas: [{ kind: 'circle', radius: 9.5 }] },
    ],
    [
      'Circle with a radius of 5 yards on the ground<br>Who gets hit',
      { signal: POOL, hits: [911], areas: [{ kind: 'circle', radius: 5 }], avoidableBy: 'all' },
    ],
    [
      'Helpful circle with a radius of 6 yards on the ground',
      {
        signal: { kind: 'ground', spells: [901] },
        areas: [{ kind: 'circle', radius: 6, isHelpful: true }],
      },
    ],
    [
      'Who carries it<br>Circle with a radius of 19 yards around the enemy<br>' +
        'Circle with a radius of 10 yards around the player when it ends<br>Who gets hit',
      {
        signal: DEBUFF,
        hits: [911, 912],
        areas: [
          { kind: 'circle', radius: 19, around: 'caster', hits: [911] },
          { kind: 'circle', radius: 10, isOnlyAtEnd: true, hits: [912] },
        ],
      },
    ],
  ])('tells what the replay shows of a mechanic: %s', (text, mechanic) => {
    expect(describeMechanic(mechanic).drawing).toBe(text);
  });

  it('tells which creatures nobody has to be hit by', () => {
    const text =
      'Everybody can also avoid the melee attacks of any creature 41 or 42. The replay shows who gets hit.';
    expect(describeBoss({ avoidableCreatures: ['41', '42'] }).split('\n')).toContain(text);
  });

  it.each<[string, PhaseStart | undefined]>([
    ['The fight starts', undefined],
    ['An enemy gets aura 901', { kind: 'auraStart', spell: 901 }],
    ['No enemy has aura 901 any longer', { kind: 'auraEnd', spell: 901 }],
    ['No player has debuff 901 any longer', { kind: 'auraEnd', on: 'player', spell: 901 }],
    ['An enemy casts 901', { kind: 'cast', spell: 901 }],
    ['Creature 41 joins the fight', { kind: 'joins', creature: '41' }],
    ['No creature 41 or 42 is alive any longer', { kind: 'dead', creatures: ['41', '42'] }],
    [
      'Creature 41 has less than 65% of its health',
      { kind: 'health', creature: '41', below: 0.65 },
    ],
  ])('tells what starts a phase: %s', (text, start) => {
    const phases = [{ name: 'Ice', start }];
    expect(readTable(describeBoss({ phases }), 'Phase')).toEqual([['Ice', text]]);
  });

  it('leaves out what a boss does not have', () => {
    const text = describeBoss({});
    expect(text).not.toContain('melee');
    expect(text).not.toContain('Starts when');
    expect(text).not.toContain('\n\n\n');
  });
});
