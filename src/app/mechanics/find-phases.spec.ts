import {
  at,
  aura,
  BOSS,
  cast,
  castStart,
  death,
  hit,
  IMP,
  interrupt,
  KILL,
  MAGE,
  melee,
  meleeLanded,
  OTHER_BOSS,
  START,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { creatureId } from '../combat-log/unit';
import { findPhases } from './find-phases';
import type { KnownBoss } from './mechanic';

const [SHELL, FREEZE, ARMOR] = [901, 902, 903];
const FREEZE_SPELL = '902,"Freeze",16';
const FROST_WARDEN: KnownBoss = {
  name: 'Frost Warden',
  mechanics: [],
  phases: [
    { name: 'Ice' },
    { name: 'Shell', start: { kind: 'auraStart', spell: SHELL } },
    { name: 'Water', start: { kind: 'auraEnd', spell: SHELL } },
    { name: 'Ice', start: { kind: 'cast', spell: FREEZE } },
    { name: 'Queen', start: { kind: 'joins', creature: creatureId(OTHER_BOSS) } },
    { name: 'Alone', start: { kind: 'dead', creatures: [OTHER_BOSS, IMP].map(creatureId) } },
  ],
};

describe('findPhases', () => {
  const [mage, warlock] = [unit(MAGE), unit(WARLOCK)];
  const [boss, queen, imp] = [unit(BOSS), unit(OTHER_BOSS), unit(IMP)];

  /** Finds the phases of a fight that takes 60 seconds and starts at second 100, in seconds after the pull. */
  function find(...lines: string[]) {
    return summarize(FROST_WARDEN, at(100, START), ...lines);
  }

  function summarize(knownBoss: KnownBoss | undefined, ...lines: string[]) {
    const { fight } = readFight(...lines, at(160, KILL));
    return findPhases(fight, knownBoss).map(({ name, from, to }) => [name, from / 1000, to / 1000]);
  }

  /** The boss, or somebody else, has the shell from one second to the other. */
  function shell(from: number, to: number, target = boss): string[] {
    return [
      at(from, aura('APPLIED', boss, target, SHELL)),
      at(to, aura('REMOVED', boss, target, SHELL)),
    ];
  }

  /** The enemy starts the cast 2 seconds before it finishes it. */
  function freeze(second: number, source = boss): string[] {
    return [
      at(second - 2, castStart(source, FREEZE_SPELL)),
      at(second, cast(source, {}, { spell: FREEZE_SPELL })),
    ];
  }

  it('follows a boss through its phases, also through those that come twice', () => {
    expect(find(...shell(110, 120), ...freeze(130), ...shell(140, 145))).toEqual([
      ['Ice', 0, 10],
      ['Shell', 10, 20],
      ['Water', 20, 28],
      ['Ice', 28, 40],
      ['Shell', 40, 45],
      ['Water', 45, 60],
    ]);
  });

  it('goes on with a phase if what starts it happens again', () => {
    expect(find(...freeze(108), ...shell(120, 125), ...freeze(130), ...freeze(140))).toEqual([
      ['Ice', 0, 20],
      ['Shell', 20, 25],
      ['Water', 25, 28],
      ['Ice', 28, 60],
    ]);
  });

  it('waits until the last of several enemies loses an aura', () => {
    const lines = [...shell(110, 120), ...shell(115, 125, queen), ...shell(125, 130, imp)];
    expect(find(...lines).at(-1)).toEqual(['Water', 30, 60]);
  });

  it('waits until the last player loses an aura, whatever the enemies have', () => {
    const start = { kind: 'auraEnd', on: 'player', spell: SHELL } as const;
    const known = { ...FROST_WARDEN, phases: [{ name: 'Fog' }, { name: 'Sun', start }] };
    const lines = [...shell(110, 120, mage), ...shell(111, 121, warlock), ...shell(112, 130)];
    expect(summarize(known, at(100, START), ...lines)).toEqual([
      ['Fog', 0, 21],
      ['Sun', 21, 60],
    ]);
  });

  it('starts a phase with the start of a slow cast', () => {
    const signal = { kind: 'cast', spells: [FREEZE], castTime: 15_000 } as const;
    const known = { ...FROST_WARDEN, mechanics: [{ name: 'Freeze', signal }] };
    const slowCast = [
      at(120, castStart(boss, FREEZE_SPELL)),
      at(135, cast(boss, {}, { spell: FREEZE_SPELL })),
    ];
    expect(summarize(known, at(100, START), ...shell(105, 110), ...slowCast)).toEqual([
      ['Ice', 0, 5],
      ['Shell', 5, 10],
      ['Water', 10, 20],
      ['Ice', 20, 60],
    ]);
  });

  it('leaves out the phases that never start', () => {
    expect(find()).toEqual([['Ice', 0, 60]]);
  });

  it('leaves out what had not started when the try ended', () => {
    const goingOn = at(159, castStart(boss, FREEZE_SPELL));
    expect(find(...shell(110, 120), goingOn)).toEqual([
      ['Ice', 0, 10],
      ['Shell', 10, 20],
      ['Water', 20, 60],
    ]);
  });

  it.each([159.95, 160])('does not change the phase when the boss dies, at second %d', (end) => {
    expect(find(...shell(150, end), at(end, death(imp)), at(end, death(queen)))).toEqual([
      ['Ice', 0, 50],
      ['Shell', 50, 60],
    ]);
  });

  it('starts with the phase that already goes on at the pull', () => {
    const lines = [
      at(90, aura('APPLIED', boss, boss, SHELL)),
      at(100, START),
      at(120, aura('REMOVED', boss, boss, SHELL)),
    ];
    expect(summarize(FROST_WARDEN, ...lines)).toEqual([
      ['Shell', 0, 20],
      ['Water', 20, 60],
    ]);
  });

  it('does not take a cast that somebody stopped for the start of a phase', () => {
    const stopped = [
      at(130, castStart(boss, FREEZE_SPELL)),
      at(131, interrupt(mage, boss, FREEZE_SPELL)),
    ];
    expect(find(...shell(110, 120), ...stopped).at(-1)).toEqual(['Water', 20, 60]);
  });

  it('does not change the phase for another spell of the boss', () => {
    const lines = [
      at(110, aura('APPLIED', boss, boss, ARMOR)),
      at(120, aura('REMOVED', boss, boss, ARMOR)),
      at(130, cast(boss)),
    ];
    expect(find(...shell(105, 107), ...lines).at(-1)).toEqual(['Water', 7, 60]);
  });

  it('only looks at what the enemies do', () => {
    const ofPlayer = [...freeze(112, mage), ...shell(115, 120, mage)];
    const later = [...freeze(130), ...shell(140, 150, mage)];
    expect(find(...shell(105, 107), ...ofPlayer, ...later)).toEqual([
      ['Ice', 0, 5],
      ['Shell', 5, 7],
      ['Water', 7, 28],
      ['Ice', 28, 60],
    ]);
  });

  it.each([
    ['deals', hit(queen, mage)],
    ['takes', melee(mage, queen)],
    // The log has only this of a melee hit while the game does not see the creature.
    ['deals unseen', meleeLanded(queen, mage)],
  ])('waits until a creature %s damage, whatever it did before', (_, damage) => {
    const before = [at(105, hit(boss, mage)), at(110, cast(queen))];
    expect(find(...before, at(120, damage), at(130, damage))).toEqual([
      ['Ice', 0, 20],
      ['Queen', 20, 60],
    ]);
  });

  it('starts the phase of a creature again only if it was gone for more than 30 seconds', () => {
    const lines = [at(105, hit(queen, mage)), ...shell(110, 112)];
    const stays = [135, 155].map((second) => at(second, hit(queen, mage)));
    expect(find(...lines, ...stays).at(-1)).toEqual(['Water', 12, 60]);
    expect(find(...lines, at(135.1, hit(queen, mage)))).toEqual([
      ['Ice', 0, 5],
      ['Queen', 5, 10],
      ['Shell', 10, 12],
      ['Water', 12, 35.1],
      ['Queen', 35.1, 60],
    ]);
  });

  it('waits until the last of several creatures is dead and not only looks dead', () => {
    const lines = [at(120, death(imp)), at(125, death(queen, { feigned: true }))];
    expect(find(...lines)).toEqual([['Ice', 0, 60]]);
    expect(find(...lines, at(130, death(queen)))).toEqual([
      ['Ice', 0, 30],
      ['Alone', 30, 60],
    ]);
  });

  it('starts a phase when a creature first has less than a part of its health', () => {
    const start = { kind: 'health', creature: creatureId(BOSS), below: 0.65 } as const;
    const known = { ...FROST_WARDEN, phases: [{ name: 'Ground' }, { name: 'Air', start }] };
    const hurt = (target: string, health: number) => hit(mage, target, { health, maxHealth: 1000 });
    const lines = [
      at(100, START),
      at(105, hurt(queen, 100)),
      at(110, hurt(boss, 650)),
      at(120, hurt(boss, 649)),
      at(125, hurt(boss, 700)),
      at(130, hurt(boss, 600)),
    ];
    expect(summarize(known, ...lines)).toEqual([
      ['Ground', 0, 20],
      ['Air', 20, 60],
    ]);
    expect(summarize(known, ...lines.slice(0, 3))).toEqual([['Ground', 0, 60]]);
  });

  it('finds none if the site does not know the boss or its phases', () => {
    const lines = [at(100, START), ...shell(110, 120)];
    expect(summarize(undefined, ...lines)).toEqual([]);
    expect(summarize({ name: 'Frost Warden', mechanics: [] }, ...lines)).toEqual([]);
  });
});
