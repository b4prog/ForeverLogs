import { describeIds, drawTable, joinParts, toAnchor } from './write-markdown';

describe('write-markdown', () => {
  it('draws a table with a line below its titles', () => {
    expect(drawTable(['Name', 'ID'], [['Frost Nova', '122']])).toBe(
      '| Name | ID |\n| --- | --- |\n| Frost Nova | 122 |',
    );
  });

  it('makes paragraphs without the empty parts', () => {
    expect(joinParts(['One', '', 'Two'])).toBe('One\n\nTwo');
  });

  it('finds the address of a heading as GitHub does', () => {
    expect(toAnchor("Al'Dorn, Warden of Ice")).toBe('aldorn-warden-of-ice');
  });

  it('lists IDs in their order, and shortens those that follow each other', () => {
    expect(describeIds([910, 905, 906, 901, 903, 902])).toBe('901 to 903, 905, 906, 910');
    expect(describeIds([])).toBe('');
  });
});
