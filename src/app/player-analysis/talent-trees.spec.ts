import { countPoints } from './talent-trees';

describe('countPoints', () => {
  it('adds up the points in each tree of the class', () => {
    const talents = [
      { nodeId: 105762, rank: 5 },
      { nodeId: 105780, rank: 1 },
      { nodeId: 105781, rank: 3 },
      // A node of another class.
      { nodeId: 104923, rank: 2 },
    ];
    expect(countPoints('Mage', talents)).toEqual([
      { tree: 'Arcane', points: 0 },
      { tree: 'Fire', points: 3 },
      { tree: 'Frost', points: 6 },
    ]);
  });
});
