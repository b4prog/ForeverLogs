import { drawEdges, drawLine, drawShape } from './room-paths';

describe('room paths', () => {
  /** Its corners are in the south-east, the south-west, the north-west and the north-east. */
  const SQUARE = [0, 0, 0, 10, 10, 10, 10, 0];

  it('has the north at the top and the west on the left', () => {
    expect(drawLine([100, 20, 130, 20, 130, -5.5])).toBe('M-20.0 -100.0L-20.0 -130.0L5.5 -130.0');
  });

  it('closes each shape', () => {
    expect(drawShape([[0, 0, 0, 1, 1, 1], SQUARE])).toBe(
      'M0.0 0.0L-1.0 0.0L-1.0 -1.0ZM0.0 0.0L-10.0 0.0L-10.0 -10.0L0.0 -10.0Z',
    );
  });

  it('has no wall where the drawing ends', () => {
    expect(drawEdges([SQUARE], { south: 0, north: 20, east: -5, west: 10 })).toEqual({
      openings: 'M0.0 0.0L-10.0 0.0L-10.0 -10.0',
      walls: 'M-10.0 -10.0L0.0 -10.0L0.0 0.0',
    });
    expect(drawEdges([SQUARE], { south: -5, north: 10, east: 0, west: 20 })).toEqual({
      walls: 'M0.0 0.0L-10.0 0.0L-10.0 -10.0',
      openings: 'M-10.0 -10.0L0.0 -10.0L0.0 0.0',
    });
  });

  it('starts a new line after each gap', () => {
    const { walls, openings } = drawEdges([SQUARE], { south: 0, north: 10, east: -5, west: 20 });
    expect(openings).toBe('M0.0 0.0L-10.0 0.0M-10.0 -10.0L0.0 -10.0');
    expect(walls).toBe('M-10.0 0.0L-10.0 -10.0M0.0 -10.0L0.0 0.0');
  });

  it('knows no wall without a frame', () => {
    expect(drawEdges([SQUARE])).toEqual({
      walls: '',
      openings: 'M0.0 0.0L-10.0 0.0L-10.0 -10.0L0.0 -10.0L0.0 0.0',
    });
  });
});
