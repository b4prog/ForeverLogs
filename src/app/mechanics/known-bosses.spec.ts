import { KNOWN_ROOMS } from '../room/known-rooms';
import { KNOWN_BOSSES } from './known-bosses';

describe('KNOWN_BOSSES', () => {
  const BOSSES = [...KNOWN_BOSSES.values()].map((boss) => [boss.name, boss] as const);

  it('has a boss for each room that the site has a drawing of', () => {
    expect([...KNOWN_BOSSES.keys()]).toEqual(expect.arrayContaining([...KNOWN_ROOMS.keys()]));
  });

  it.each(BOSSES)('has each spell of %s only once', (_, { mechanics }) => {
    const spells = mechanics.flatMap(({ hits = [] }) => hits);
    expect(new Set(spells).size).toBe(spells.length);
  });

  it.each(BOSSES)('has areas of %s only for hits that the mechanic has', (_, { mechanics }) => {
    for (const { hits, areas = [] } of mechanics) {
      expect(hits ?? []).toEqual(expect.arrayContaining(areas.flatMap((area) => area.hits ?? [])));
    }
  });

  it.each(BOSSES)('only has hits of %s among its tank busters', (_, { mechanics }) => {
    for (const { hits = [], tankBusters = [] } of mechanics) {
      expect(hits).toEqual(expect.arrayContaining([...tankBusters]));
    }
  });

  it.each(BOSSES)('has areas of %s that help only where nothing hurts', (_, { mechanics }) => {
    const helpful = mechanics.filter(({ areas = [] }) =>
      areas.some((area) => area.kind === 'circle' && area.isHelpful),
    );
    expect(helpful.filter(({ hits }) => hits)).toEqual([]);
  });

  it.each(BOSSES)('knows the debuffs that pools of %s take away', (_, { mechanics }) => {
    const signals = mechanics.flatMap(({ signal }) => signal ?? []);
    const cleared = signals.flatMap((signal) =>
      signal.kind === 'pool' && signal.clears !== undefined ? signal.clears : [],
    );
    const carried = signals.flatMap((signal) =>
      signal.kind === 'aura' && signal.on === 'player' ? signal.spells : [],
    );
    expect(carried).toEqual(expect.arrayContaining(cleared));
  });

  it.each(BOSSES)('has one phase of %s that starts with the pull, if any', (_, { phases = [] }) => {
    const atPull = phases.filter(({ start }) => !start);
    expect(atPull).toHaveLength(Math.min(phases.length, 1));
  });

  it('has neither areas nor phases nor tank busters of a boss that no log has confirmed', () => {
    const unproven = [...KNOWN_BOSSES.values()].filter(({ isFromGuides }) => isFromGuides);
    expect(unproven.flatMap(({ phases = [] }) => phases)).toEqual([]);
    expect(
      unproven.flatMap(({ mechanics }) => mechanics.flatMap(({ areas = [] }) => areas)),
    ).toEqual([]);
    expect(
      unproven.flatMap(({ mechanics }) => mechanics.flatMap(({ tankBusters = [] }) => tankBusters)),
    ).toEqual([]);
  });

  it('has the breath of Onyxia from its first to its last piece, without other spells', () => {
    const breath = KNOWN_BOSSES.get(1084)?.mechanics.find(({ name }) => name === 'Breath');
    expect(breath?.hits).toEqual(expect.arrayContaining([17086, 17095, 17097]));
    expect(breath?.hits).not.toContain(17096);
    expect(breath?.hits).not.toContain(17098);
  });
});
