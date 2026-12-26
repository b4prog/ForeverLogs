import type { Room } from './room';
import { findBox, measureFloor, placeIn } from './room-box';

/** A hall of 100 yards from the west to the east, and 60 from the north to the south. */
const HALL = [0, 0, 0, 100, 60, 100, 60, 0];

/** A hall next to it, in the north and in the east. */
const ANNEX = [60, 0, 60, -20, 90, -20, 90, 0];

const FRAME = { south: 0, north: 90, east: -20, west: 100 };

describe('measureFloor', () => {
  it('has every part of the floor', () => {
    expect(measureFloor({ floor: [HALL, ANNEX] })).toEqual({
      ...{ x: -100, y: -90 },
      ...{ width: 120, height: 90 },
    });
  });
});

describe('findBox', () => {
  it('ends where a drawing ends', () => {
    const room: Room = { floor: [HALL], frame: FRAME };
    expect(findBox(room)).toEqual({ x: -100, y: -60, width: 100, height: 60 });
  });

  it('leaves some space around a floor from a log', () => {
    expect(findBox({ floor: [HALL] })).toEqual({ x: -105, y: -65, width: 110, height: 70 });
  });
});

describe('placeIn', () => {
  const box = findBox({ floor: [HALL], frame: FRAME });

  it('has the west at the left and the north at the top', () => {
    expect(placeIn(box, { x: 60, y: 100 })).toEqual({ left: 0, top: 0 });
    expect(placeIn(box, { x: 45, y: 90 })).toEqual({ left: 10, top: 25 });
    expect(placeIn(box, { x: 0, y: 0 })).toEqual({ left: 100, top: 100 });
  });

  it.each([
    ['north', { x: 61, y: 50 }],
    ['south', { x: -1, y: 50 }],
    ['west', { x: 30, y: 101 }],
    ['east', { x: 30, y: -1 }],
  ])('gives nothing for a point that is too far in the %s', (_, point) => {
    expect(placeIn(box, point)).toBeUndefined();
  });
});
