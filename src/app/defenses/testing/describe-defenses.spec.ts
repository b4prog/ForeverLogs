import type { Defense } from '../defense';
import { describeDefenses } from './describe-defenses';

const BARRIER: Defense = {
  key: 'barrier',
  name: 'Barrier of Bark',
  origin: 'Druid',
  scope: 'self',
  activation: 'cooldown',
  effects: [{ kind: 'lessDamage', percent: 20 }],
  casts: [901],
  auras: [901],
};

describe('describeDefenses', () => {
  /** Finds the cells of each row of the table below a heading. */
  function readTable(text: string, heading: string): string[][] {
    const parts = text.split('\n\n');
    const table = parts[parts.indexOf(heading) + 1];
    const rows = table?.split('\n').slice(2) ?? [];
    return rows.map((row) => row.slice(2, -2).split(' | '));
  }

  /** What the list has about a defense. */
  function describeDefense(changes: Partial<Defense>) {
    const text = describeDefenses([{ ...BARRIER, ...changes }]);
    const [row = []] = readTable(text, '## Druid');
    const [name, family, effects, scope, start, time, logged, source, evidence] = row;
    return { name, family, effects, scope, start, time, logged, source, evidence };
  }

  it('has a chapter for each origin with entries, sorted by their family and their name', () => {
    const text = describeDefenses([
      { ...BARRIER, origin: 'item', name: 'Oak Charm' },
      { ...BARRIER, activation: 'standing', name: 'Skin of Stone' },
      { ...BARRIER, activation: 'standing', name: 'Ring of Moss' },
      BARRIER,
    ]);
    expect(text.match(/^##.*$/gm)).toEqual([
      '## How to read the tables',
      '## What the log does not show',
      '## Druid',
      '## Items',
    ]);
    expect(
      readTable(text, '## Druid').map(([name]) => name?.replace(/^\[(.*)\].*$/, '$1')),
    ).toEqual(['Barrier of Bark', 'Ring of Moss', 'Skin of Stone']);
  });

  it('counts the entries of each family and those that a log has', () => {
    const text = describeDefenses([
      BARRIER,
      { ...BARRIER, isInLogs: true },
      { ...BARRIER, scope: 'attacker' },
      { ...BARRIER, origin: 'set' },
    ]);
    const [, , table = ''] = text.split('\n\n');
    const rows = table.split('\n').map((row) => row.slice(2, -2).split(' | '));
    const [titles = []] = rows;
    const count = (from: string) => {
      const cells = rows.find(([name]) => name === from) ?? [];
      return Object.fromEntries(titles.map((title, index) => [title, cells[index]]));
    };
    expect(count('[Druid](#druid)')).toMatchObject({
      'Personal cooldowns': '2',
      'Attacker debuffs': '1',
      Risks: '',
      All: '3',
      'In a log': '1',
    });
    expect(count('[Item sets](#item-sets)')).toMatchObject({
      'Items and equipment': '1',
      All: '1',
    });
    expect(count('**All**')).toMatchObject({ All: '4', 'In a log': '1' });
  });

  it('tells what a defense does, for whom and how it starts', () => {
    expect(describeDefense({})).toEqual({
      name: '[Barrier of Bark](https://www.wowhead.com/forever/spell=901)',
      family: 'Personal cooldowns',
      effects: '20% less damage taken',
      scope: 'The user',
      start: 'At the right moment',
      time: '',
      logged: 'Cast and aura 901',
      source: '',
      evidence: 'Game data',
    });
  });

  it.each([
    [{ seconds: 12, cooldown: 900, charges: 2 }, 'Lasts 12 s<br>Every 15 min<br>2 charges'],
    [{ seconds: 7200, charges: 1 }, 'Lasts 2 h<br>1 charge'],
    [{ cooldown: 90 }, 'Every 90 s'],
  ])('writes the times %j as "%s"', (times, text) => {
    expect(describeDefense(times).time).toBe(text);
  });

  it('names the IDs that a cast, its aura and its heal share only once', () => {
    const logged = (changes: Partial<Defense>) => describeDefense(changes).logged;
    expect(logged({ heals: [901] })).toBe('Cast, aura and heal 901');
    expect(logged({ auras: [902, 903, 904], heals: [905] })).toBe(
      'Cast 901<br>Aura 902 to 904<br>Heal 905',
    );
    expect(logged({ isHidden: true })).toBe('Cast 901');
  });

  it('tells what a defense comes from, and leads to its item', () => {
    const { name, source } = describeDefense({
      items: [70, 71],
      sets: [5],
      enchantments: [6],
      triggers: [7],
      talent: 8,
    });
    expect(name).toBe('[Barrier of Bark](https://www.wowhead.com/forever/item=70)');
    expect(source).toBe('Item 70, 71<br>Set 5<br>Enchantment 6<br>Trigger 7<br>Talent 8');
  });

  it('tells which evidence there is, and what is not clear', () => {
    expect(describeDefense({ isInLogs: true }).evidence).toBe('In a log');
    expect(describeDefense({ doubt: 'It may be gone.' }).evidence).toBe(
      'Game data<br>Not clear: It may be gone.',
    );
  });

  it('names what the log does not show, or only in part', () => {
    const { casts, auras, ...silent } = BARRIER;
    const text = describeDefenses([
      { ...silent, name: 'Thick Bark', triggers: [7] },
      { ...silent, casts, auras, name: 'Totem of Oak', origin: 'Shaman', isHidden: true },
    ]);
    expect(text).toContain(
      'nothing about these 1, so the site never shows them: Thick Bark (Druid).',
    );
    expect(text).toContain('Of these 1, it only tells when somebody used them');
    expect(text).toContain('how long they lasted: Totem of Oak (Shaman).');
  });
});
