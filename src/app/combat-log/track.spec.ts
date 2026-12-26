import { findMoment, type Life, type Sample, type Track } from './track';

describe('findMoment', () => {
  const sample = (time: number, changes: Partial<Sample> = {}): Sample => ({
    ...{ time, x: 0, y: 0, facing: 0, health: 1000, maxHealth: 1000 },
    ...changes,
  });

  /** A unit that is there for 60 seconds. */
  const life = (samples: Sample[], changes: Partial<Life> = {}): Life => ({
    ...{ start: 0, end: 60_000, hasDied: false, samples },
    ...changes,
  });

  const track = (...lives: Life[]): Track => ({ guid: 'Player-1', role: 'player', lives });

  it('moves on a straight line from one place in the log to the next one', () => {
    const player = track(
      life([sample(1000, { x: 10, y: -4 }), sample(3000, { x: 20, y: 0 }), sample(4000)]),
    );
    expect(findMoment(player, 1000)).toMatchObject({ x: 10, y: -4 });
    expect(findMoment(player, 1500)).toMatchObject({ x: 12.5, y: -3 });
    expect(findMoment(player, 3000)).toMatchObject({ x: 20, y: 0 });
    expect(findMoment(player, 3500)).toMatchObject({ x: 10, y: 0 });
  });

  it('finds the right place among many', () => {
    const samples = Array.from({ length: 50 }, (_, index) => sample(index * 100, { x: index }));
    const player = track(life(samples));
    const places = samples.map(({ time }) => findMoment(player, time + 50)?.x);
    expect(places.slice(0, 49)).toEqual(samples.slice(0, 49).map(({ x }) => x + 0.5));
  });

  it('has the health of the last event until the next one', () => {
    const player = track(
      life([sample(1000, { health: 800 }), sample(2000, { health: 250, maxHealth: 500 })]),
    );
    expect([0, 1000, 1999, 2000, 60_000].map((time) => findMoment(player, time)?.health)).toEqual([
      0.8, 0.8, 0.8, 0.5, 0.5,
    ]);
  });

  it('never has more health than the maximum', () => {
    const player = track(
      life([sample(1000, { health: 1500 }), sample(2000, { health: 0, maxHealth: 0 })]),
    );
    expect(findMoment(player, 1000)?.health).toBe(1);
    expect(findMoment(player, 2000)?.health).toBe(0);
  });

  it('turns the shorter way', () => {
    const turn = (from: number, to: number) => {
      const player = track(life([sample(0, { facing: from }), sample(1000, { facing: to })]));
      return findMoment(player, 500)?.facing;
    };
    expect(turn(1, 2)).toBeCloseTo(1.5);
    expect(turn(6, 0.5)).toBeCloseTo((6 + 0.5 + 2 * Math.PI) / 2);
    expect(turn(0.5, 6)).toBeCloseTo((0.5 + 6 - 2 * Math.PI) / 2);
  });

  it('stays at the first place before it, and at the last one after it', () => {
    const player = track(life([sample(2000, { x: 5 }), sample(3000, { x: 7 })]));
    expect(findMoment(player, 0)).toMatchObject({ x: 5, isGuess: false });
    expect(findMoment(player, 7000)).toMatchObject({ x: 7, isDead: false });
  });

  it('has the place of an event at the very end', () => {
    const player = track(life([sample(1000), sample(60_000, { x: 7, y: 3 })]));
    expect(findMoment(player, 60_000)).toMatchObject({ x: 7, y: 3, facing: 0 });
  });

  it('tells when the log has nothing for a while, so that the place can be wrong', () => {
    const player = track(
      life([sample(5000), sample(10_000), sample(15_001), sample(55_000), sample(55_100)]),
    );
    const guesses = [4999, 5000, 9999, 10_000, 15_000, 15_001, 54_999, 55_000, 55_100, 60_000];
    expect(guesses.map((time) => findMoment(player, time)?.isGuess)).toEqual([
      ...[false, false, false],
      ...[true, true, true, true],
      ...[false, false, false],
    ]);
  });

  it('counts from the start of a life to its first event, and from the last one to its end', () => {
    const player = track(life([sample(12_000), sample(14_000)], { start: 8000, end: 20_000 }));
    expect([8000, 13_000, 14_000].map((time) => findMoment(player, time)?.isGuess)).toEqual([
      ...[false, false, true],
    ]);
  });

  it('stays where it died', () => {
    const dead = life([sample(1000, { x: 5 }), sample(2000, { x: 8, health: 0 })], {
      end: 2100,
      hasDied: true,
    });
    expect(findMoment(track(dead), 2099)).toMatchObject({ x: 8, isDead: false });
    expect(findMoment(track(dead), 2100)).toEqual({
      ...{ x: 8, y: 0, facing: 0, health: 0 },
      ...{ isDead: true, isGuess: false },
    });
    expect(findMoment(track(dead), 60_000)).toMatchObject({ x: 8, isDead: true, isGuess: false });
  });

  it('can die long after the last event, or at the same time', () => {
    const lost = track(life([sample(1000, { x: 8 })], { end: 9000, hasDied: true }));
    expect(findMoment(lost, 8999)).toMatchObject({ x: 8, isDead: false, isGuess: true });
    expect(findMoment(lost, 9000)).toMatchObject({ x: 8, isDead: true, isGuess: false });
    const killed = track(life([sample(1000, { x: 8 })], { end: 1000, hasDied: true }));
    expect(findMoment(killed, 1000)).toMatchObject({ x: 8, isDead: true });
    expect(findMoment(killed, 5000)).toMatchObject({ x: 8, isDead: true });
  });

  it('is alive again with the next life', () => {
    const player = track(
      life([sample(1000, { x: 5 })], { end: 2000, hasDied: true }),
      life([sample(9000, { x: 40, health: 300 })], { start: 9000 }),
    );
    expect(findMoment(player, 8999)).toMatchObject({ x: 5, health: 0, isDead: true });
    expect(findMoment(player, 9000)).toMatchObject({ x: 40, health: 0.3, isDead: false });
  });

  it('gives nothing before a creature comes and after it disappears', () => {
    const add = track(life([sample(5000), sample(8000)], { start: 5000, end: 8000 }));
    expect(findMoment(add, 4999)).toBeUndefined();
    expect(findMoment(add, 5000)).toBeDefined();
    expect(findMoment(add, 8000)).toBeDefined();
    expect(findMoment(add, 8001)).toBeUndefined();
  });

  it('gives nothing if the log never tells where a player was', () => {
    expect(findMoment(track(life([])), 1000)).toBeUndefined();
    expect(findMoment(track(), 1000)).toBeUndefined();
  });
});
