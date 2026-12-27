import { KNOWN_BOSSES } from './known-bosses';

describe('KNOWN_BOSSES', () => {
  const BOSSES = [...KNOWN_BOSSES.values()].map((boss) => [boss.name, boss] as const);

  it.each(BOSSES)('has each spell of %s only once', (_, { mechanics }) => {
    const spells = mechanics.flatMap(({ hits = [] }) => hits);
    expect(new Set(spells).size).toBe(spells.length);
  });

  it.each(BOSSES)('has areas of %s only for hits that the mechanic has', (_, { mechanics }) => {
    for (const { hits, areas = [] } of mechanics) {
      expect(hits ?? []).toEqual(expect.arrayContaining(areas.flatMap((area) => area.hits ?? [])));
    }
  });

  it.each(BOSSES)('has one phase of %s that starts with the pull, if any', (_, { phases = [] }) => {
    const atPull = phases.filter(({ start }) => !start);
    expect(atPull).toHaveLength(Math.min(phases.length, 1));
  });

  it('has the breath of Onyxia from its first to its last piece', () => {
    const breath = KNOWN_BOSSES.get(1084)?.mechanics.find(({ name }) => name === 'Breath');
    expect(breath?.hits).toEqual(expect.arrayContaining([17086, 17097]));
    expect(breath?.hits).not.toContain(17098);
  });
});
