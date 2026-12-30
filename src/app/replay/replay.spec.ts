import {
  at,
  BOSS,
  cast,
  castStart,
  combatantInfo,
  death,
  FROSTBOLT,
  heal,
  hit,
  IMP,
  KILL,
  MAGE,
  OTHER_BOSS,
  placeMarker,
  START,
  unit,
  WARLOCK,
  WOLF,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { SLOW_CASTS } from '../mechanics/testing/slow-casts';
import { Replay } from './replay';

describe('Replay', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
  const OTHER_MAGE = 'Player-5001-0B0B0B0B';
  const otherMage = unit(OTHER_MAGE).replace('Somebody', 'Zephyra-Thornwell-Normal-EU');

  function replay(...events: string[]): Replay {
    return new Replay(readFight(at(100, START), ...events, at(160.5, KILL)).fight);
  }

  it('tells who everybody is: the creatures in the order of the log, the players by class and name', () => {
    const units = replay(
      at(100, combatantInfo(WARLOCK, 1490)),
      at(100, combatantInfo(OTHER_MAGE, 1482)),
      at(100, combatantInfo(MAGE, 1482)),
      at(101, cast(warlock)),
      at(102, cast(otherMage)),
      at(103, cast(mage)),
      at(104, hit(mage, unit(IMP), { level: 62 })),
      at(105, heal(mage, unit(OTHER_BOSS, '0xa18'))),
      at(106, hit(mage, boss)),
    ).unitsAt(10_000);
    expect(units.map(({ id, name, role, color }) => [id, name, role, color])).toEqual([
      [IMP, 'Imp', 'add', 'var(--loss)'],
      [OTHER_BOSS, 'Ice Queen', 'friend', 'var(--gain)'],
      [BOSS, 'Frost Warden', 'boss', 'var(--loss)'],
      [MAGE, 'Ilvara Dawnwhisper', 'player', 'var(--mage)'],
      [OTHER_MAGE, 'Zephyra Thornwell', 'player', 'var(--mage)'],
      [WARLOCK, 'Morthan Duskweaver', 'player', 'var(--warlock)'],
    ]);
  });

  it('has a color for a player whose class the log does not tell', () => {
    const [player] = replay(at(101, cast(mage))).unitsAt(0);
    expect(player).toMatchObject({ name: 'Ilvara Dawnwhisper', color: 'var(--text-muted)' });
    expect(player?.playerClass).toBeUndefined();
  });

  it('tells where everybody is at any time', () => {
    const fight = replay(
      at(101, cast(mage, { x: 10, y: 20 })),
      at(102, cast(mage, { x: 14, y: 22 })),
      at(120, hit(mage, boss, { x: 30, y: 40, health: 500 })),
    );
    expect(fight.unitsAt(1500).map(({ now }) => now)).toMatchObject([undefined, { x: 12, y: 21 }]);
    expect(fight.unitsAt(20_000)[0]?.now).toMatchObject({ x: 30, y: 40, health: 0.5 });
  });

  it('knows who is dead, also without a place', () => {
    const fight = replay(at(101, cast(mage)), at(102, hit(warlock, boss)), at(110, death(warlock)));
    const read = (time: number) =>
      fight.unitsAt(time).map(({ id, isDead, now }) => [id, isDead, now !== undefined]);
    expect(read(9999)).toContainEqual([WARLOCK, false, false]);
    expect(read(10_000)).toEqual([
      [BOSS, false, true],
      [MAGE, false, true],
      [WARLOCK, true, false],
    ]);
  });

  it('tells what everybody casts, and nothing for the dead', () => {
    const fight = replay(
      at(110, castStart(mage)),
      at(112, cast(mage, {}, { spell: FROSTBOLT })),
      at(112, cast(warlock)),
      at(112, hit(mage, boss)),
      at(113, death(warlock)),
    );
    const read = (time: number) =>
      fight.unitsAt(time).map(({ id, cast: spell }) => [id, spell?.state, spell?.progress]);
    expect(read(11_000)).toEqual([
      [BOSS, undefined, undefined],
      [MAGE, 'casting', 0.5],
      [WARLOCK, undefined, undefined],
    ]);
    expect(read(12_999)).toEqual([
      [BOSS, undefined, undefined],
      [MAGE, 'finished', undefined],
      [WARLOCK, 'finished', undefined],
    ]);
    expect(read(13_000)[2]).toEqual([WARLOCK, undefined, undefined]);
  });

  it.each(SLOW_CASTS)('has the whole cast of spell %i of encounter %i', (id, encounterId, time) => {
    const spell = `${id.toString()},"Long Winter",16`;
    const { fight } = readFight(
      ...[at(100, START), at(101, hit(mage, boss)), at(110, castStart(boss, spell))],
      ...[at(110 + time, cast(boss, {}, { spell })), at(160.5, KILL)],
    );
    const units = new Replay({ ...fight, encounterId }).unitsAt(1000 * (10 + time) - 1);
    expect(units.find(({ role }) => role === 'boss')?.cast?.state).toBe('casting');
  });

  it('names the target of a cast, with the color that it has in the replay', () => {
    const fight = replay(
      at(100, combatantInfo(MAGE, 1482)),
      at(101, hit(mage, boss)),
      at(110, cast(mage, {}, { spell: FROSTBOLT, target: boss })),
      at(120, cast(mage, {}, { target: mage })),
      at(130, cast(mage, {}, { target: unit(WOLF, '0x1112') })),
      at(140, cast(mage)),
    );
    const read = (time: number) => fight.unitsAt(time).find(({ id }) => id === MAGE)?.target;
    expect(read(10_000)).toMatchObject({ name: 'Frost Warden', color: 'var(--loss)' });
    expect(read(10_000)?.now?.health).toBe(0.9);
    // The replay already has the health of somebody who casts on themselves, and none for a pet.
    expect(read(20_000)).toEqual({ name: 'Ilvara Dawnwhisper', color: 'var(--mage)' });
    expect(read(30_000)).toEqual({ name: 'Greyfang', color: 'var(--gain)' });
    expect(read(40_000)).toBeUndefined();
    expect(read(25_000)).toBeUndefined();
  });

  it('tells where a unit was at any time, but not one that is not in the replay', () => {
    const fight = replay(
      at(100, combatantInfo(MAGE, 1482)),
      at(101, cast(mage, { x: 10, y: 20 })),
      at(103, cast(mage, { x: 20, y: 20 })),
      at(103, hit(mage, unit(WOLF, '0x1112'), { x: 5, y: 5 })),
    );
    expect(fight.momentOf(MAGE, 2000)).toMatchObject({ x: 15, y: 20, isGuess: false });
    expect(fight.momentOf(MAGE, 20_000)).toMatchObject({ x: 20, y: 20, isGuess: true });
    expect(fight.momentOf(WOLF, 3000)).toBeUndefined();
    expect(fight.momentOf(WARLOCK, 3000)).toBeUndefined();
  });

  it('tells when units come, and when a player comes back to life', () => {
    const { arrivals } = replay(
      at(100, combatantInfo(MAGE, 1482)),
      at(101, cast(mage)),
      at(110, hit(mage, unit(IMP), { level: 62 })),
      at(120, death(mage)),
      at(130, cast(mage)),
    );
    expect(arrivals).toEqual(new Set([0, 10_000, 30_000]));
  });

  it('knows which resources there are', () => {
    const { resources } = replay(
      at(101, cast(mage, { power: '0,10,100,0' })),
      at(102, cast(warlock, { power: '1,10,1000,0' })),
      at(103, hit(mage, boss)),
    );
    expect([...resources]).toEqual(['mana', 'rage']);
  });

  it('knows how long the fight takes, when players died, and the raid markers', () => {
    const { duration, deaths, markers } = replay(
      at(101, hit(mage, boss)),
      at(110, death(mage)),
      at(115, death(unit(IMP))),
      at(120, placeMarker(2, 10, 20)),
      at(130.5, death(warlock)),
    );
    expect(duration).toBe(60_500);
    expect(deaths).toEqual([10_000, 30_500]);
    expect(markers).toEqual([{ marker: 2, x: 10, y: 20, from: 20_000, to: Infinity }]);
  });
});
