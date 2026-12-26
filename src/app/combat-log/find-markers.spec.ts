import { findMarkers } from './find-markers';
import { at, KILL, placeMarker, removeMarker, START } from './testing/invented-log';
import { readFight } from './testing/read-fight';

describe('findMarkers', () => {
  it('finds the markers that somebody places, moves and removes', () => {
    const { fight } = readFight(
      at(100, START),
      at(110, placeMarker(0, 10, -20.5)),
      at(115, placeMarker(7, 30, 40)),
      at(120, placeMarker(0, 12, -20.5)),
      at(130, removeMarker(0)),
      at(140, placeMarker(0, 14, -20.5)),
      at(160, KILL),
    );
    expect(findMarkers(fight)).toEqual([
      { marker: 0, x: 10, y: -20.5, from: 10_000, to: 20_000 },
      { marker: 7, x: 30, y: 40, from: 15_000, to: Infinity },
      { marker: 0, x: 12, y: -20.5, from: 20_000, to: 30_000 },
      { marker: 0, x: 14, y: -20.5, from: 40_000, to: Infinity },
    ]);
  });

  it('has the markers from before the pull', () => {
    const { fight } = readFight(
      at(10, placeMarker(3, 1, 2)),
      at(20, placeMarker(3, 5, 6)),
      at(20, placeMarker(4, 7, 8)),
      at(30, removeMarker(5)),
      at(100, START),
      at(130, removeMarker(3)),
      at(160, KILL),
    );
    expect(findMarkers(fight)).toEqual([
      { marker: 3, x: 5, y: 6, from: 0, to: 30_000 },
      { marker: 4, x: 7, y: 8, from: 0, to: Infinity },
    ]);
  });

  it('ignores a marker that somebody removes although it is not there', () => {
    const { fight } = readFight(at(100, START), at(110, removeMarker(1)), at(160, KILL));
    expect(findMarkers(fight)).toEqual([]);
  });
});
