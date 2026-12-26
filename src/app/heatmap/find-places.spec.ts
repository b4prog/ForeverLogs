import type { Life, Sample, Track } from '../combat-log/track';
import { findPlaces } from './find-places';

describe('findPlaces', () => {
  const sample = (time: number, x: number): Sample => ({
    ...{ time, x, y: -x, facing: 0, health: 1000, maxHealth: 1000 },
  });

  const track = (...lives: Life[]): Track => ({ guid: 'Player-1', role: 'player', lives });

  const life = (samples: Sample[], end: number, hasDied = false): Life => ({
    ...{ start: samples[0]?.time ?? 0, end, hasDied, samples },
  });

  it('has a place for each quarter of a second, also between two places of the log', () => {
    const player = track(life([sample(0, 0), sample(1000, 4)], 2000));
    const places = findPlaces([player], { start: 0, end: 1500 });
    expect(places.map(({ x }) => x)).toEqual([0, 1, 2, 3, 4, 4]);
    expect(places.map(({ x, y }) => x + y)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('only has the places of the chosen part of the fight, of every unit', () => {
    const [player, other] = [1, 7].map((x) => track(life([sample(0, x)], 4000)));
    const places = findPlaces(
      [player, other].filter((unit) => unit !== undefined),
      {
        start: 1000,
        end: 1500,
      },
    );
    expect(places.map(({ x }) => x)).toEqual([1, 1, 7, 7]);
  });

  it('leaves out the time when a player was dead', () => {
    const player = track(life([sample(0, 1)], 500, true), life([sample(1000, 5)], 1500));
    const places = findPlaces([player], { start: 0, end: 1500 });
    expect(places.map(({ x }) => x)).toEqual([1, 1, 5, 5]);
  });

  it('leaves out the time when the log does not tell for certain where a player was', () => {
    const player = track(life([sample(0, 1), sample(500, 2), sample(9000, 3)], 9500));
    const places = findPlaces([player], { start: 0, end: 9500 });
    expect(places.map(({ x }) => x)).toEqual([1, 1.5, 3, 3]);
  });

  it('has nothing for a player whose place the log never tells', () => {
    expect(findPlaces([track(life([], 1000))], { start: 0, end: 1000 })).toEqual([]);
  });
});
