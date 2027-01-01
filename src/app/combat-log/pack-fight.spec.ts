import { packFight, unpackFight } from './pack-fight';
import {
  at,
  aura,
  BOSS,
  combatantInfo,
  hit,
  IMP,
  KILL,
  MAGE,
  START,
  unit,
  WARLOCK,
} from './testing/invented-log';
import { readFight } from './testing/read-fight';

describe('packFight', () => {
  const [mage, warlock] = [unit(MAGE), unit(WARLOCK)];
  const mageHitsBoss = hit(mage, unit(BOSS));

  /** What the log says before the pull, and that the lines of the fight do not repeat. */
  const linesBefore = [
    at(0, 'ZONE_CHANGE,3052,"The Deeps",243'),
    at(1, 'ZONE_CHANGE,3052,"A Cave",243'),
    at(2, `SPELL_SUMMON,${warlock},${unit(IMP)},1,"Called",32`),
    at(3, `${aura('APPLIED_DOSE', mage, mage)},3`),
    at(4, aura('REFRESH', mage, mage)),
    at(5, 'WORLD_MARKER_PLACED,3052,4,11.00,12.00'),
  ];
  const lines = [
    at(100, START),
    at(100, combatantInfo(MAGE, 1482)),
    at(100, combatantInfo(WARLOCK, 1490)),
    at(101, 'ZONE_CHANGE,3052,"A Crypt",243'),
    at(102, hit(unit(IMP, '0x2112'), unit(BOSS))),
    at(103, 'SPELL_JUGGLED,1'),
    at(104, `${aura('REMOVED_DOSE', mage, mage)},2`),
    at(105, 'WORLD_MARKER_REMOVED,4'),
    at(160, KILL),
    at(160.05, mageHitsBoss),
  ];

  /** Compresses a text without the code under test. */
  function gzip(text: string): Promise<ArrayBuffer> {
    const stream = new Response(text).body?.pipeThrough(new CompressionStream('gzip'));
    return new Response(stream).arrayBuffer();
  }

  it('gives back the same fight, with what it knows from before the pull', async () => {
    const found = readFight(...linesBefore, ...lines);
    expect(found.fight).toMatchObject({
      instanceName: 'The Deeps',
      players: [{ name: 'Ilvara-Dawnwhisper-Normal-EU' }, { name: 'Morthan-Duskweaver-Normal-EU' }],
      auras: [{ type: 'SPELL_AURA_REFRESH', stacks: 3 }],
      markers: [{ marker: 4 }],
    });
    expect([...found.fight.owners]).toEqual([[IMP, WARLOCK]]);
    expect(await unpackFight(await packFight(found))).toEqual(found.fight);
  });

  it('gives back the class of a player whom the log only listed at an earlier pull', async () => {
    const found = readFight(
      at(1, combatantInfo(MAGE, 1482)),
      at(100, START),
      at(101, mageHitsBoss),
      at(160, KILL),
    );
    expect(found.fight.players).toMatchObject([{ guid: MAGE, playerClass: 'Mage' }]);
    expect(await unpackFight(await packFight(found))).toEqual(found.fight);
  });

  it('gives back a fight whose end is missing', async () => {
    const found = readFight(
      at(10, START),
      at(11, aura('APPLIED', warlock, unit(IMP), 11726)),
      at(12, hit(unit(IMP, '0x1112'), unit(BOSS))),
      at(13, aura('APPLIED', mage, unit(IMP), 11726)),
    );
    const fight = await unpackFight(await packFight(found));
    expect(fight).toEqual(found.fight);
    expect(fight.result).toBe('unfinished');
  });

  it('keeps the characters of every language', async () => {
    const found = readFight(at(10, START.replace('Frost Warden', 'Gardien 서리 🔥')), at(40, KILL));
    expect((await unpackFight(await packFight(found))).name).toBe('Gardien 서리 🔥');
  });

  // Visitors have logs in this format. If this test fails, the site cannot read them anymore.
  it('reads the format that visitors already have', async () => {
    const context = {
      instanceId: 3052,
      instanceName: 'The Deeps',
      players: [{ guid: MAGE, name: 'Ilvara-Dawnwhisper-Normal-EU', playerClass: 'Mage' }],
      owners: [[IMP, WARLOCK]],
      auras: [
        {
          type: 'SPELL_AURA_REFRESH',
          time: 1_798_142_404_000,
          kind: 'aura',
          source: { guid: MAGE, name: 'Ilvara-Dawnwhisper-Normal-EU', flags: 1298, raidFlags: 0 },
          target: { guid: MAGE, name: 'Ilvara-Dawnwhisper-Normal-EU', flags: 1298, raidFlags: 0 },
          spell: { id: 10157, name: 'Arcane Intellect', school: 64 },
          auraType: 'BUFF',
          stacks: 3,
        },
      ],
      markers: [
        {
          type: 'WORLD_MARKER_PLACED',
          time: 1_798_142_405_000,
          kind: 'worldMarkerPlaced',
          instanceId: 3052,
          marker: 4,
          x: 11,
          y: 12,
        },
      ],
    };
    const text = [JSON.stringify(context), ...lines].join('\n');
    const { owners, ...fight } = await unpackFight(await gzip(text));
    expect(fight).toMatchObject({
      name: 'Frost Warden',
      instanceName: 'The Deeps',
      result: 'kill',
      players: [{ guid: MAGE, name: 'Ilvara-Dawnwhisper-Normal-EU' }, { guid: WARLOCK }],
      auras: context.auras,
      markers: context.markers,
    });
    expect([...owners]).toEqual([[IMP, WARLOCK]]);
    expect(fight.events).toHaveLength(lines.length - 1);
  });

  it('stops a fight at its end, even if a line that was kept after it can be read now', async () => {
    const text = ['{"instanceId":3052,"players":[],"owners":[],"auras":[],"markers":[]}', ...lines];
    const fight = await unpackFight(await gzip([...text, at(300, mageHitsBoss)].join('\n')));
    expect(fight.events).toHaveLength(lines.length - 1);
  });

  it('refuses something else than a fight', async () => {
    const text = '{"instanceId":3052,"players":[],"owners":[],"auras":[],"markers":[]}';
    await expect(unpackFight(await gzip(text))).rejects.toThrow('There is no fight');
  });
});
