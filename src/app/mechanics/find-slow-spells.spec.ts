import { findSlowSpells } from './find-slow-spells';
import type { KnownBoss } from './mechanic';

describe('findSlowSpells', () => {
  it('has only the casts of a boss that tell how long they take', () => {
    const boss: KnownBoss = {
      name: 'Frost Warden',
      mechanics: [
        { name: 'Hail', hits: [911] },
        { name: 'Frost Mark', signal: { kind: 'aura', on: 'player', spells: [901] } },
        { name: 'Blizzard', signal: { kind: 'cast', spells: [902], lasts: 3000 } },
        { name: 'Long Winter', signal: { kind: 'cast', spells: [903, 904], castTime: 15_000 } },
        { name: 'Ice Age', signal: { kind: 'cast', spells: [905], castTime: 25_000 } },
      ],
    };
    expect([...findSlowSpells(boss)]).toEqual([
      [903, 15_000],
      [904, 15_000],
      [905, 25_000],
    ]);
  });

  it('has nothing for a boss that the site does not know', () => {
    expect([...findSlowSpells(undefined)]).toEqual([]);
  });
});
