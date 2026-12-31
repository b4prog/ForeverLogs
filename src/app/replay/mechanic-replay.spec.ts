import {
  at,
  aura,
  BOSS,
  cast,
  castStart,
  combatantInfo,
  death,
  debuff,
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
import { hasAvoidable } from '../mechanics/find-avoidable';
import { findOccurrences } from '../mechanics/find-occurrences';
import { KNOWN_BOSSES } from '../mechanics/known-bosses';
import type { KnownBoss, Mechanic } from '../mechanics/mechanic';
import { drawArea } from './draw-area';
import { MechanicReplay } from './mechanic-replay';
import { Replay } from './replay';

const [BOMB, FROST, CHILL, POOL, BREATH, HUNT, WEB, KNIVES] = [
  901, 902, 903, 904, 905, 906, 907, 908,
];
const [BOMB_HIT, CHILL_HIT, POOL_HIT, BREATH_HIT, STORM_HIT] = [911, 913, 914, 915, 916];
const [SLAM, SPRING, SLUSH_HIT, ORB] = [909, 910, 919, 920];
/** The invented log gives this one with `debuff`. */
const SUNDER = 11597;

const ICE_POOL: Mechanic = {
  name: 'Ice Pool',
  signal: { kind: 'ground', spells: [POOL] },
  hits: [POOL_HIT],
  avoidableBy: 'all',
  areas: [{ kind: 'circle', radius: 5 }],
};
const FROST_WARDEN: KnownBoss = {
  name: 'Frost Warden',
  mechanics: [
    {
      name: 'Frost Bomb',
      signal: { kind: 'aura', on: 'player', spells: [BOMB] },
      hits: [BOMB, BOMB_HIT],
      areas: [{ kind: 'circle', radius: 8, isOnlyAtEnd: true, hits: [BOMB_HIT] }],
    },
    {
      name: 'Frost Ring',
      signal: { kind: 'aura', on: 'player', spells: [FROST] },
      areas: [{ kind: 'circle', radius: 6 }],
    },
    {
      name: 'Chill',
      signal: { kind: 'aura', on: 'player', spells: [CHILL] },
      hits: [CHILL_HIT],
      areas: [{ kind: 'circle', radius: 19, around: 'caster' }],
    },
    ICE_POOL,
    {
      name: 'Breath',
      signal: { kind: 'cast', spells: [BREATH] },
      hits: [BREATH_HIT],
      avoidableBy: 'others',
      areas: [{ kind: 'cone', angle: 45, reach: 20 }],
    },
    { name: 'Sunder', signal: { kind: 'aura', on: 'player', spells: [SUNDER] } },
    { name: 'Hunt', signal: { kind: 'aura', on: 'player', spells: [HUNT] }, hasLink: true },
    { name: 'Web', signal: { kind: 'cast', on: 'player', spells: [WEB], lasts: 10_000 } },
    {
      name: 'Knives',
      signal: { kind: 'cast', spells: [KNIVES] },
      hits: [KNIVES],
      areas: [{ kind: 'circle', radius: 10 }],
    },
    {
      name: 'Frost Orb',
      signal: { kind: 'cast', spells: [ORB], lasts: 1000 },
      hits: [ORB],
      areas: [{ kind: 'circle', radius: 12, around: 'target' }],
    },
    { name: 'Cold Rage', signal: { kind: 'aura', on: 'enemy', spells: [899] } },
    { name: 'Storm', hits: [STORM_HIT] },
    {
      name: 'Slush',
      signal: { kind: 'pool', leftBy: 'cast', spells: [SLAM], delay: 4000 },
      hits: [SLUSH_HIT],
      avoidableBy: 'all',
      areas: [{ kind: 'circle', radius: 7 }],
    },
    {
      name: 'Warm Spring',
      signal: { kind: 'pool', leftBy: 'cast', spells: [SPRING], delay: 2000, clears: SUNDER },
      areas: [{ kind: 'circle', radius: 6, isHelpful: true }],
    },
  ],
  avoidableCreatures: [creatureId(IMP)],
};

describe('MechanicReplay', () => {
  /** Nobody sees this creature. It only stands on the ground. */
  const PUDDLE = 'Creature-0-5001-3052-41-250009-00004D5E72';
  const [mage, warlock, boss, puddle] = [unit(MAGE), unit(WARLOCK), unit(BOSS), unit(PUDDLE)];
  const BREATH_SPELL = '905,"Breath",4';

  /** Reads a fight that takes 60 seconds and starts at second 100. Both players start at 0 0, and the boss at 10 0. */
  function read(lines: string[], known = FROST_WARDEN) {
    const { fight } = readFight(
      at(100, START),
      at(100, combatantInfo(MAGE, 1482)),
      at(100, combatantInfo(WARLOCK, 1490)),
      at(100, cast(mage, { x: 0, y: 0 })),
      at(100, cast(warlock, { x: 0, y: 0 })),
      at(100, hit(mage, boss, { x: 10, y: 0, facing: 0 })),
      ...lines,
      at(160, KILL),
    );
    const occurrences = findOccurrences(fight, known);
    const mechanics = new MechanicReplay(fight, known, occurrences, new Replay(fight));
    /** Shows a number of seconds after the pull. */
    const show = (second: number) => mechanics.marksAt(1000 * second);
    return {
      show,
      signs: [...mechanics.signs],
      /** Where each area is, and whether it hurts. */
      areas: (second: number) =>
        show(second).areas.map(({ transform, isActive }) => [transform, isActive]),
      /** Who carries what, with its stacks and its position. */
      carried: (second: number) =>
        show(second).carried.map(({ player, spellId, stacks, position }) => {
          return [player, spellId, stacks, position];
        }),
      hits: (second: number) => show(second).hits.map(({ id, color }) => [id, color]),
    };
  }

  function attack(spellId: number, target: string, source = boss, school = 16): string {
    const spell = `${spellId.toString()},"Attack",${school.toString()}`;
    return hit(source, target, {}, { spell });
  }

  /** The mage walks 3 yards to the north each second, from the second 102 to the end. */
  const WALK = Array.from({ length: 58 }, (_, index) =>
    at(102 + index, cast(mage, { x: 3 * index, y: 0 })),
  );

  it('has nothing to show of a fight without any mechanic', () => {
    const { signs, show } = read([at(101, hit(boss, mage))]);
    expect(signs).toEqual([]);
    expect(show(1)).toEqual({ areas: [], links: [], carried: [], hits: [] });
  });

  it('has nothing to show of a cast that somebody stopped', () => {
    const { signs, areas } = read([
      at(102, castStart(boss, BREATH_SPELL)),
      at(103, interrupt(mage, boss, BREATH_SPELL)),
    ]);
    expect(signs).toEqual([]);
    expect(areas(102.5)).toEqual([]);
  });

  it('keeps an area on the ground at its place until it is gone, whoever walks away', () => {
    const { signs, show, areas } = read([
      ...WALK,
      at(105, aura('APPLIED', puddle, puddle, POOL)),
      at(105, cast(puddle, { x: 40, y: -5, facing: 2 })),
      at(120, aura('REMOVED', puddle, puddle, POOL)),
    ]);
    expect(signs).toEqual(['area']);
    expect(areas(4.99)).toEqual([]);
    const [pool] = show(5).areas;
    expect(pool).toEqual({
      id: '0 0',
      color: 'var(--arcane)',
      now: { x: 40, y: -5, facing: 2, isGuess: false },
      shape: drawArea({ kind: 'circle', radius: 5 }),
      transform: 'translate(5.00 -40.00)',
      isActive: true,
      isHelpful: false,
      spellId: POOL,
    });
    expect(show(19.99).areas).toEqual([pool]);
    expect(areas(20)).toEqual([]);
  });

  it('keeps an area for half a second if it is gone earlier', () => {
    const { areas } = read([
      at(105, aura('APPLIED', puddle, puddle, POOL)),
      at(105, cast(puddle, { x: 40, y: -5 })),
      at(105.1, aura('REMOVED', puddle, puddle, POOL)),
    ]);
    expect(areas(5.49)).toEqual([['translate(5.00 -40.00)', true]]);
    expect(areas(5.5)).toEqual([]);
  });

  it('does not show an area if the log never tells where it is', () => {
    const { signs, areas } = read([at(105, aura('APPLIED', puddle, puddle, POOL))]);
    expect(signs).toEqual([]);
    expect(areas(6)).toEqual([]);
  });

  it('shows a pool that a cast left until the end of the fight, first as one that will hurt', () => {
    const { signs, show, areas } = read([
      ...WALK,
      at(105, cast(boss, { x: 40, y: -5 }, { spell: '909,"Slam",1' })),
      at(120, attack(SLUSH_HIT, warlock, boss, 32)),
    ]);
    expect(signs).toEqual(['area', 'comingArea', 'hit']);
    expect(areas(4.99)).toEqual([]);
    expect(areas(5)).toEqual([['translate(5.00 -40.00)', false]]);
    expect(areas(9)).toEqual([['translate(5.00 -40.00)', true]]);
    // This is the end of the fight.
    expect(areas(60)).toEqual([['translate(5.00 -40.00)', true]]);
    // The slam itself is physical, and has another icon.
    expect(show(5).areas[0]).toMatchObject({ color: 'var(--shadow)', spellId: SLUSH_HIT });
  });

  it('shows a pool that helps as soon as it does, until somebody uses it up', () => {
    const { signs, show, areas, carried } = read([
      at(104, debuff('APPLIED', boss, mage)),
      at(105, cast(puddle, { x: 3, y: 0 }, { spell: '910,"Warm Spring",16' })),
      at(120, debuff('REMOVED', boss, mage)),
    ]);
    expect(signs).toEqual(['helpfulArea', 'carried']);
    expect(areas(6.99)).toEqual([]);
    expect(show(7).areas).toEqual([
      {
        ...{ id: '1 0', color: 'var(--gain)', spellId: SPRING, isActive: true, isHelpful: true },
        now: { x: 3, y: 0, facing: 3, isGuess: false },
        shape: drawArea({ kind: 'circle', radius: 6, isHelpful: true }),
        transform: 'translate(0.00 -3.00)',
      },
    ]);
    expect([areas(19.99), carried(19.99)].map(({ length }) => length)).toEqual([1, 1]);
    expect([areas(20), carried(20)].map(({ length }) => length)).toEqual([0, 0]);
  });

  it('shows a pool that helps for half a second if somebody uses it up at once', () => {
    const { signs, areas } = read([
      at(104, debuff('APPLIED', boss, mage)),
      at(105, cast(puddle, { x: 3, y: 0 }, { spell: '910,"Warm Spring",16' })),
      at(107, debuff('REMOVED', boss, mage)),
    ]);
    expect(signs).toEqual(['helpfulArea', 'carried']);
    expect([6.99, 7, 7.49, 7.5].map((second) => areas(second).length)).toEqual([0, 1, 1, 0]);
  });

  it('has no sign of what a pool would only do after the end of the fight', () => {
    const slamAt = (second: number) =>
      read([at(second, cast(boss, { x: 40, y: -5 }, { spell: '909,"Slam",1' }))]).signs;
    const springAt = (second: number) =>
      read([at(second, cast(puddle, { x: 3, y: 0 }, { spell: '910,"Warm Spring",16' }))]).signs;
    expect([slamAt(156), slamAt(156.1)]).toEqual([['area', 'comingArea'], ['comingArea']]);
    expect([springAt(158), springAt(158.1)]).toEqual([['helpfulArea'], []]);
  });

  it('does not show an area around a creature that the raid never hurt', () => {
    const { signs, areas } = read([
      at(105, aura('APPLIED', puddle, mage, CHILL)),
      at(106, cast(puddle, { x: 40, y: -5 })),
    ]);
    expect(signs).toEqual(['carried']);
    expect(areas(6)).toEqual([]);
  });

  it('shows an area around an enemy as soon as the log tells where that enemy is', () => {
    const imp = unit(IMP);
    const { signs, areas } = read([
      at(105, aura('APPLIED', imp, mage, CHILL)),
      at(108, hit(mage, imp, { x: 10, y: 5, level: 62 })),
    ]);
    expect(signs).toEqual(['area', 'carried']);
    expect(areas(7.99)).toEqual([]);
    expect(areas(8)).toEqual([['translate(-5.00 -10.00)', true]]);
  });

  it('moves an area with the player who carries it', () => {
    const { signs, areas, show } = read([
      ...WALK,
      at(105, aura('APPLIED', boss, mage, FROST)),
      at(110, aura('REMOVED', boss, mage, FROST)),
    ]);
    expect(signs).toEqual(['area', 'carried']);
    expect(areas(5)).toEqual([['translate(0.00 -9.00)', true]]);
    expect(areas(7.5)).toEqual([['translate(0.00 -16.50)', true]]);
    // The icon next to the ring already tells what it is.
    expect(show(5).areas[0]?.spellId).toBeUndefined();
  });

  it('moves an area with the enemy that gave the debuff', () => {
    const { areas } = read([
      ...WALK,
      at(105, aura('APPLIED', boss, mage, CHILL)),
      at(106, hit(mage, boss, { x: 10, y: 5 })),
      at(110, aura('REMOVED', boss, mage, CHILL)),
    ]);
    expect(areas(6)).toEqual([['translate(-5.00 -10.00)', true]]);
  });

  it('shows how far a bomb will reach, and then its explosion where the player was', () => {
    const { signs, areas } = read([
      ...WALK,
      at(105, aura('APPLIED', boss, mage, BOMB)),
      at(110, aura('REMOVED', boss, mage, BOMB)),
    ]);
    expect(signs).toEqual(['area', 'comingArea', 'carried']);
    expect(areas(5)).toEqual([['translate(0.00 -9.00)', false]]);
    expect(areas(9)).toEqual([['translate(0.00 -21.00)', false]]);
    expect(areas(10)).toEqual([['translate(0.00 -24.00)', true]]);
    expect(areas(10.49)).toEqual([['translate(0.00 -24.00)', true]]);
    expect(areas(10.5)).toEqual([]);
  });

  it.each([
    ['is still there when the fight ends', []],
    ['goes away in the last moment of the fight', [at(160, aura('REMOVED', boss, mage, BOMB))]],
  ])('does not let a bomb explode that %s', (_, end) => {
    const { signs, areas, carried } = read([at(105, aura('APPLIED', boss, mage, BOMB)), ...end]);
    expect(signs).toEqual(['comingArea', 'carried']);
    expect(areas(60)).toEqual([['translate(0.00 0.00)', false]]);
    expect(carried(60)).toEqual([[MAGE, BOMB, 1, 0]]);
  });

  it('shows where a breath will hurt during its cast, and that it hurts', () => {
    const { signs, areas, show } = read([
      at(105, castStart(boss, BREATH_SPELL)),
      at(107, cast(boss, { x: 10, y: 0, facing: Math.PI / 2 }, { spell: BREATH_SPELL })),
    ]);
    expect(signs).toEqual(['area', 'comingArea']);
    expect(areas(4.99)).toEqual([]);
    expect(areas(5)).toEqual([['translate(0.00 -10.00) rotate(-90.0)', false]]);
    expect(areas(7)).toEqual([['translate(0.00 -10.00) rotate(-90.0)', true]]);
    expect(areas(7.5)).toEqual([]);
    expect(show(5).areas[0]).toMatchObject({
      color: 'var(--fire)',
      shape: drawArea({ kind: 'cone', angle: 45, reach: 20 }),
    });
    expect(show(5).areas[0]?.spellId).toBeUndefined();
  });

  it('moves an area with the player at whom an enemy casts, until the cast is finished', () => {
    const spell = '920,"Frost Orb",16';
    const { signs, areas, carried, hits } = read([
      ...WALK,
      at(105, castStart(boss, spell)),
      at(108, cast(boss, { x: 10, y: 0 }, { spell, target: mage })),
      ...[mage, warlock].map((target) => at(109, attack(ORB, target))),
    ]);
    expect(signs).toEqual(['area', 'comingArea', 'hit']);
    expect(areas(5)).toEqual([['translate(0.00 -9.00)', false]]);
    expect(areas(7.99)).toEqual([['translate(0.00 -17.97)', false]]);
    expect(areas(8)).toEqual([['translate(0.00 -18.00)', true]]);
    // The mage walks on, and it still hits whoever was there.
    expect(areas(8.99)).toEqual([['translate(0.00 -18.00)', true]]);
    expect(areas(9)).toEqual([]);
    expect(carried(8)).toEqual([]);
    // It hits its target anyway.
    expect(hits(9)).toEqual([[WARLOCK, 'var(--frost)']]);
  });

  it('marks the target of a cast that hurts around the enemy', () => {
    const { hits } = read([
      at(105, cast(boss, {}, { spell: '908,"Knives",1', target: mage })),
      at(105, attack(KNIVES, mage)),
    ]);
    expect(hits(5)).toEqual([[MAGE, 'var(--frost)']]);
  });

  it('shows a cast that the log misses where the enemy was, as soon as it hits somebody', () => {
    const { signs, areas } = read([
      at(104, hit(mage, boss, { x: 10, y: 5, facing: Math.PI / 2 })),
      at(105, attack(BREATH_HIT, warlock)),
    ]);
    expect(signs).toEqual(['area']);
    expect(areas(4.99)).toEqual([]);
    expect(areas(5)).toEqual([['translate(-5.00 -10.00) rotate(-90.0)', true]]);
    expect(areas(5.5)).toEqual([]);
  });

  it('has the color of what hurts in an area, even if the signal or another hit has its own', () => {
    const { show } = read([
      at(105, cast(boss, {}, { spell: BREATH_SPELL })),
      at(105, attack(BREATH_HIT, warlock)),
      // This one hits nobody.
      at(115, cast(boss, {}, { spell: BREATH_SPELL })),
      at(120, aura('APPLIED', boss, mage, BOMB)),
      at(122, aura('REMOVED', boss, mage, BOMB)),
      at(122, attack(BOMB_HIT, warlock)),
      // Only the explosion before has an area.
      at(123, attack(BOMB, mage, boss, 4)),
    ]);
    const colors = [5, 15, 20].map((second) => show(second).areas[0]?.color);
    expect(colors).toEqual(['var(--frost)', 'var(--frost)', 'var(--frost)']);
  });

  it('counts the stacks of what a player carries', () => {
    const { signs, show, carried } = read([
      at(105, debuff('APPLIED', boss, mage)),
      at(110, debuff('APPLIED_DOSE', boss, mage, 2)),
      at(115, debuff('APPLIED_DOSE', boss, mage, 3)),
      at(120, debuff('REMOVED_DOSE', boss, mage, 2)),
      at(125, debuff('REMOVED', boss, mage)),
    ]);
    expect(signs).toEqual(['carried']);
    const stacks = [4.99, 5, 9.99, 10, 15, 20, 25].map((second) => carried(second));
    expect(stacks).toEqual([[], ...[1, 1, 2, 3, 2].map((count) => [[MAGE, SUNDER, count, 0]]), []]);
    expect(show(5).carried[0]).toMatchObject({ color: 'var(--physical)', now: { x: 0, y: 0 } });
  });

  it('counts what a player already carries, but not what others do', () => {
    const { carried } = read([
      at(105, aura('APPLIED', boss, mage, BOMB)),
      at(106, debuff('APPLIED', boss, warlock)),
      at(107, debuff('APPLIED', boss, mage)),
      at(110, aura('REMOVED', boss, mage, BOMB)),
    ]);
    expect(carried(8)).toEqual([
      [MAGE, BOMB, 1, 0],
      [WARLOCK, SUNDER, 1, 0],
      [MAGE, SUNDER, 1, 1],
    ]);
    expect(carried(10)).toEqual([
      [WARLOCK, SUNDER, 1, 0],
      [MAGE, SUNDER, 1, 0],
    ]);
  });

  it('links a player with the enemy that gave the debuff, wherever both go', () => {
    const { signs, show } = read([
      ...WALK,
      at(105, aura('APPLIED', boss, mage, HUNT)),
      at(106, hit(mage, boss, { x: 10, y: 5 })),
      at(110, aura('REMOVED', boss, mage, HUNT)),
    ]);
    expect(signs).toEqual(['carried', 'link']);
    expect(show(4.99).links).toEqual([]);
    expect(show(6).links).toMatchObject([
      { id: '0', color: 'var(--arcane)', start: { x: 10, y: 5 }, now: { x: 12, y: 0 } },
    ]);
    expect(show(9).links).toMatchObject([{ start: { x: 10, y: 5 }, now: { x: 21, y: 0 } }]);
    expect(show(10).links).toEqual([]);
  });

  it('links a player with a statue that nobody can hurt', () => {
    const { signs, show } = read([
      at(105, aura('APPLIED', puddle, mage, HUNT)),
      at(106, cast(puddle, { x: 40, y: -5 })),
    ]);
    expect(signs).toEqual(['carried', 'link']);
    expect(show(5).links).toMatchObject([
      { start: { x: 40, y: -5, isGuess: false }, now: { x: 0, y: 0 } },
    ]);
  });

  it('only has a line where the log tells both ends, and only for a mechanic with one', () => {
    const { signs, show } = read([
      at(105, aura('APPLIED', puddle, mage, HUNT)),
      at(105, aura('APPLIED', boss, warlock, FROST)),
    ]);
    expect(signs).toEqual(['area', 'carried']);
    expect(show(5).carried).toHaveLength(2);
    expect(show(5).links).toEqual([]);
  });

  it.each([
    ['until it is over', [], 17],
    ['until that player dies', [at(112, death(mage)), at(113, cast(mage))], 12],
  ])('marks the player at whom an enemy casts something that is no aura %s', (_, lines, end) => {
    const spell = '907,"Web",8';
    const { signs, carried } = read([
      at(105, castStart(boss, spell)),
      at(107, cast(boss, {}, { spell, target: mage })),
      ...lines,
    ]);
    expect(signs).toEqual(['carried']);
    const web = [[MAGE, WEB, 1, 0]];
    expect([4.99, 5, end - 0.01, end, end + 2].map(carried)).toEqual([[], web, web, [], []]);
  });

  it('does not show what only an enemy has', () => {
    const { signs } = read([at(105, aura('APPLIED', boss, boss, 899))]);
    expect(signs).toEqual([]);
  });

  it('marks a player for a second after a hit that nobody has to take', () => {
    const { signs, hits } = read([at(105, attack(POOL_HIT, mage, puddle))]);
    expect(signs).toEqual(['hit']);
    expect(hits(4.99)).toEqual([]);
    expect(hits(5)).toEqual([[MAGE, 'var(--frost)']]);
    expect(hits(5.99)).toEqual([[MAGE, 'var(--frost)']]);
    expect(hits(6)).toEqual([]);
  });

  it('marks a player where they are, and not where the hit came', () => {
    const { show } = read([
      ...WALK,
      at(108, `SPELL_MISSED,${puddle},${mage},914,"Attack",16,RESIST,nil,120,ST`),
    ]);
    const places = [8, 8.5].map((second) => show(second).hits[0]?.now);
    expect(places).toMatchObject([{ x: 18 }, { x: 19.5 }]);
  });

  it('marks a player only once, with the color of the last hit', () => {
    const { hits } = read([
      at(105, attack(POOL_HIT, mage, puddle)),
      at(105.4, attack(POOL_HIT, warlock, puddle)),
      at(105.6, attack(POOL_HIT, mage, puddle, 32)),
    ]);
    expect(hits(5.5)).toEqual([
      [MAGE, 'var(--frost)'],
      [WARLOCK, 'var(--frost)'],
    ]);
    expect(hits(5.6)).toEqual([
      [MAGE, 'var(--shadow)'],
      [WARLOCK, 'var(--frost)'],
    ]);
    expect(hits(6.5)).toEqual([[MAGE, 'var(--shadow)']]);
  });

  it('marks who is near the player with the bomb, but not that player', () => {
    const { hits } = read([
      at(105, aura('APPLIED', boss, mage, BOMB)),
      at(107, attack(BOMB, mage)),
      at(110, aura('REMOVED', boss, mage, BOMB)),
      at(110, attack(BOMB_HIT, mage)),
      at(110, attack(BOMB_HIT, warlock)),
    ]);
    expect(hits(7)).toEqual([]);
    expect(hits(10)).toEqual([[WARLOCK, 'var(--frost)']]);
  });

  it('marks who is near a cast, but not whom the debuff hurts that it left', () => {
    const { hits } = read([
      at(105, cast(boss, {}, { spell: '908,"Knives",1' })),
      at(105, attack(KNIVES, mage)),
      at(108, attack(KNIVES, mage)),
    ]);
    expect(hits(5)).toEqual([[MAGE, 'var(--frost)']]);
    expect(hits(8)).toEqual([]);
  });

  it('does not mark a player whom the bomb of another player missed', () => {
    const { hits } = read([
      at(105, aura('APPLIED', boss, mage, BOMB)),
      at(110, aura('REMOVED', boss, mage, BOMB)),
      at(110, `SPELL_MISSED,${boss},${warlock},911,"Attack",16,RESIST,nil,120,ST`),
    ]);
    expect(hits(10)).toEqual([]);
  });

  it('has the color of the last hit, whichever mechanic it belongs to', () => {
    const { hits } = read([
      at(105, aura('APPLIED', boss, mage, BOMB)),
      at(110, aura('REMOVED', boss, mage, BOMB)),
      at(110, attack(BOMB_HIT, warlock)),
      at(110.5, attack(POOL_HIT, warlock, puddle, 32)),
    ]);
    expect(hits(10)).toEqual([[WARLOCK, 'var(--frost)']]);
    expect(hits(10.5)).toEqual([[WARLOCK, 'var(--shadow)']]);
  });

  it('does not mark the tank of a breath, and nobody whom an attack hits anyway', () => {
    const { signs, hits } = read([
      at(104, melee(boss, mage)),
      at(104, meleeLanded(boss, mage)),
      at(105, cast(boss, {}, { spell: BREATH_SPELL })),
      at(105, attack(BREATH_HIT, mage)),
      at(105, attack(BREATH_HIT, warlock)),
      at(108, attack(STORM_HIT, mage)),
    ]);
    expect(signs).toEqual(['area', 'hit']);
    expect(hits(5)).toEqual([[WARLOCK, 'var(--frost)']]);
    expect(hits(8)).toEqual([]);
  });

  it('marks a player whom an enemy hits that nobody has to fight in melee', () => {
    const { hits } = read([
      at(105, meleeLanded(unit(IMP), mage)),
      at(110, meleeLanded(unit(OTHER_BOSS), mage)),
    ]);
    expect(hits(5)).toEqual([[MAGE, 'var(--physical)']]);
    expect(hits(10)).toEqual([]);
  });

  it('knows that the place of a player is a guess', () => {
    const { show } = read([
      at(105, aura('APPLIED', boss, mage, BOMB)),
      at(105, attack(POOL_HIT, warlock, puddle)),
      at(110, cast(mage, { x: 30, y: 0 })),
      at(112, cast(mage, { x: 30, y: 0 })),
    ]);
    const isGuess = (second: number) => {
      const { areas, carried } = show(second);
      return [...areas, ...carried].map(({ now }) => now.isGuess);
    };
    expect(isGuess(8)).toEqual([true, true]);
    expect(isGuess(11)).toEqual([false, false]);
  });

  it('leaves out a player whose place the log never tells', () => {
    const NOBODY_SEES = 'Player-5001-0C0C0C0C';
    const hidden = unit(NOBODY_SEES);
    const { signs, show } = read([
      at(100, combatantInfo(NOBODY_SEES, 1482)),
      at(105, aura('APPLIED', boss, hidden, BOMB)),
      at(105, `SPELL_MISSED,${puddle},${hidden},914,"Attack",16,IMMUNE,nil,ST`),
      at(110, aura('REMOVED', boss, hidden, BOMB)),
    ]);
    expect(signs).toEqual([]);
    expect(show(5)).toEqual({ areas: [], links: [], carried: [], hits: [] });
  });

  it('shows the same at a time, whatever it showed before', () => {
    const { show } = read([
      ...WALK,
      at(105, aura('APPLIED', boss, mage, BOMB)),
      at(106, aura('APPLIED', puddle, puddle, POOL)),
      at(106, cast(puddle, { x: 40, y: -5 })),
      at(108, attack(POOL_HIT, mage, puddle)),
      at(108, debuff('APPLIED', boss, mage)),
      at(109, debuff('APPLIED_DOSE', boss, mage, 2)),
      at(110, aura('REMOVED', boss, mage, BOMB)),
      at(112, castStart(boss, BREATH_SPELL)),
      at(114, cast(boss, {}, { spell: BREATH_SPELL })),
    ]);
    const seconds = Array.from({ length: 61 }, (_, index) => index / 4);
    const onward = seconds.map((second) => show(second));
    const backward = [...seconds].reverse().map((second) => show(second));
    expect(backward.reverse()).toEqual(onward);
    expect(onward.filter(({ areas }) => areas.length > 1).length).toBeGreaterThan(10);
  });

  it.each(
    [...KNOWN_BOSSES.values()].filter(hasAvoidable).map((known) => [known.name, known] as const),
  )('marks the players whom an attack of %s hits that they can avoid', (_, known) => {
    const { mechanics, avoidableCreatures = [] } = known;
    const spells = mechanics.flatMap(({ avoidableBy, hits: all = [] }) => (avoidableBy ? all : []));
    const creature = BOSS.replace(creatureId(BOSS), avoidableCreatures[0] ?? '');
    const line = spells[0]
      ? [attack(spells[0], warlock), attack(spells[0], mage)]
      : [meleeLanded(unit(creature), mage)];
    const { signs, hits } = read(
      line.map((fields) => at(105, fields)),
      known,
    );
    expect(signs).toContain('hit');
    expect(hits(5).map(([id]) => id)).toContain(MAGE);
  });
});
