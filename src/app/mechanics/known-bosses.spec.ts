import { KNOWN_BOSSES } from './known-bosses';

describe('KNOWN_BOSSES', () => {
  const BOSSES = [...KNOWN_BOSSES.values()].map((boss) => [boss.name, boss] as const);

  it.each(BOSSES)('has each spell of %s only once', (_, { mechanics }) => {
    const spells = mechanics.flatMap(({ hits }) => hits);
    expect(new Set(spells).size).toBe(spells.length);
  });

  it('has the breath of Onyxia from its first to its last piece', () => {
    const breath = KNOWN_BOSSES.get(1084)?.mechanics.find(({ name }) => name === 'Breath');
    expect(breath?.hits).toEqual(expect.arrayContaining([17086, 17097]));
    expect(breath?.hits).not.toContain(17098);
  });
});
