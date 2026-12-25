import type { Fight } from './fight';
import { FightFinder } from './fight-finder';
import { readEvent } from './read-event';

// Every name and every identifier of a player or a creature in this file is invented.
const NO_GUID = '0000000000000000';
const NOBODY = `${NO_GUID},nil,0x80000000,0x80000000`;
const MAGE = 'Player-5001-0A1B2C3D';
const WARLOCK = 'Player-5001-0F0E0D0C';
const BOSS = 'Creature-0-5001-3052-41-250001-00004D5E6F';
const OTHER_BOSS = 'Creature-0-5001-3052-41-250002-00004D5E70';
const IMP = 'Creature-0-5001-3052-41-250003-00004D5E71';

const NAMES = new Map([
  [MAGE, 'Ilvara-Dawnwhisper-Normal-EU'],
  [WARLOCK, 'Morthan-Duskweaver-Normal-EU'],
  [BOSS, 'Frost Warden'],
  [OTHER_BOSS, 'Ice Queen'],
]);

const START = 'ENCOUNTER_START,3999,"Frost Warden",243,10,3052';
const KILL = 'ENCOUNTER_END,3999,"Frost Warden",243,10,1,60000';
const WIPE = 'ENCOUNTER_END,3999,"Frost Warden",243,10,0,60000';

/** In milliseconds, for a number of seconds after 20:00. */
function time(seconds: number): number {
  return Date.UTC(2026, 11, 24, 20) + seconds * 1000;
}

/** A line of the log, a number of seconds after 20:00. */
function at(seconds: number, fields: string): string {
  const clock = new Date(time(seconds)).toISOString().slice(11, 23);
  return `12/24/2026 ${clock}0  ${fields}`;
}

function unit(guid: string, flags = guid.startsWith('Player-') ? '0x512' : '0xa48'): string {
  return `${guid},"${NAMES.get(guid) ?? 'Somebody'}",${flags},0x80000000`;
}

function state(unitFields: string, { owner = NO_GUID, health = 900, level = 63 } = {}): string {
  const [guid] = unitFields.split(',');
  return [guid, owner, health, '1000,0,0,0,0,0,0,0,0,0,0,1.00,2.00,0,3.0', level].join();
}

/** The source hurts the target, which has this state afterwards. */
function hit(source: string, target: string, targetState = {}): string {
  const amounts = '100,100,-1,16,0,0,0,nil,nil,nil,ST';
  return `SPELL_DAMAGE,${source},${target},116,"Frostbolt",16,${state(target, targetState)},${amounts}`;
}

function aura(change: string, source: string, target: string, spellId = 10157): string {
  return `SPELL_AURA_${change},${source},${target},${spellId.toString()},"Arcane Intellect",64,BUFF`;
}

function combatantInfo(guid: string, specializationId: number): string {
  const statistics = Array.from({ length: 22 }, () => 0).join();
  return `COMBATANT_INFO,${guid},1,${statistics},${specializationId.toString()},[],(0,0,0,0),[],[],1,0,0,0`;
}

function findFights(...lines: string[]): Fight[] {
  const finder = new FightFinder();
  const fights = lines.map((line) => finder.add(readEvent(line)));
  return [...fights, finder.finish()].filter((fight) => fight !== undefined);
}

function findFight(...lines: string[]): Fight {
  const [fight, ...others] = findFights(...lines);
  if (!fight || others.length > 0) {
    throw new Error('Expected a single fight');
  }
  return fight;
}

/** A fight from 100 to 200 seconds with these events, after others that came before the pull. */
function fightWith(events: string[], eventsBefore: string[] = []): Fight {
  return findFight(
    ...eventsBefore.map((fields, index) => at(index, fields)),
    at(100, START),
    ...events.map((fields, index) => at(101 + index, fields)),
    at(200, WIPE),
  );
}

function types({ events }: Fight): string[] {
  return events.map((event) => event.type);
}

describe('FightFinder', () => {
  const mageHitsBoss = hit(unit(MAGE), unit(BOSS));
  const mageHitsImp = hit(unit(MAGE), unit(IMP), { level: 61 });

  it('splits a log into tries, and drops the rest', () => {
    const fights = findFights(
      at(0, mageHitsImp),
      at(10, START),
      at(12, mageHitsBoss),
      at(40, WIPE),
      at(60, mageHitsImp),
      at(100, START),
      at(130, mageHitsBoss),
      at(160.5, KILL),
      at(200, mageHitsImp),
    );
    const encounter = {
      encounterId: 3999,
      name: 'Frost Warden',
      difficultyId: 243,
      groupSize: 10,
      instanceId: 3052,
    };
    expect(fights).toMatchObject([
      { ...encounter, startTime: time(10), endTime: time(40), result: 'wipe' },
      { ...encounter, startTime: time(100), endTime: time(160.5), result: 'kill' },
    ]);
    expect(fights.map(types)).toEqual([
      ['ENCOUNTER_START', 'SPELL_DAMAGE', 'ENCOUNTER_END'],
      ['ENCOUNTER_START', 'SPELL_DAMAGE', 'ENCOUNTER_END'],
    ]);
  });

  it('finds nothing in a log without an encounter', () => {
    expect(findFights(at(0, mageHitsImp), at(1, mageHitsImp))).toEqual([]);
  });

  it('gives a fight as soon as the log is past it', () => {
    const finder = new FightFinder();
    const add = (line: string) => finder.add(readEvent(line));
    expect(add(at(10, START))).toBeUndefined();
    expect(add(at(40, WIPE))).toBeUndefined();
    expect(add(at(40.1, mageHitsBoss))).toBeUndefined();
    expect(add(at(40.101, mageHitsBoss))).toMatchObject({ result: 'wipe' });
    expect(finder.finish()).toBeUndefined();
  });

  it('keeps the killing blow and the death of the boss, which come after the end', () => {
    const fight = findFight(
      at(10, START),
      at(60, KILL),
      at(60.003, mageHitsBoss),
      at(60.034, `UNIT_DIED,${NOBODY},${unit(BOSS)},0`),
      at(60.5, mageHitsImp),
    );
    expect(types(fight)).toEqual(['ENCOUNTER_START', 'ENCOUNTER_END', 'SPELL_DAMAGE', 'UNIT_DIED']);
    expect(fight.endTime).toBe(time(60));
  });

  it('ignores an end without a start, and the end of another encounter', () => {
    const otherEnd = 'ENCOUNTER_END,4000,"Ice Queen",243,10,1,60000';
    expect(findFights(at(5, KILL))).toEqual([]);
    expect(findFight(at(10, START), at(30, otherEnd), at(40, WIPE))).toMatchObject({
      result: 'wipe',
      endTime: time(40),
    });
  });

  it('ignores the start of a recording, which can be at the wrong place in the log', () => {
    const header =
      'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18';
    const fight = findFight(
      at(10, START),
      at(500, header),
      at(12, mageHitsBoss),
      at(40, WIPE),
      at(500, header),
      at(40.05, mageHitsBoss),
    );
    expect(types(fight)).toEqual([
      'ENCOUNTER_START',
      'SPELL_DAMAGE',
      'ENCOUNTER_END',
      'SPELL_DAMAGE',
    ]);
  });

  describe('when the end is missing', () => {
    it('gives a fight that stops with the log', () => {
      expect(findFight(at(10, START), at(12, mageHitsBoss))).toMatchObject({
        result: 'unfinished',
        endTime: time(12),
      });
    });

    it('stops the fight with the last event of a boss', () => {
      const fights = findFights(
        at(10, START),
        at(12, mageHitsBoss),
        at(13, mageHitsImp),
        at(14, hit(unit(BOSS), unit(MAGE), { level: 60 })),
        at(90, mageHitsImp),
        at(100, START),
        at(101, mageHitsBoss),
        at(150, KILL),
      );
      expect(fights).toMatchObject([
        { result: 'unfinished', startTime: time(10), endTime: time(14) },
        { result: 'kill', startTime: time(100), endTime: time(150) },
      ]);
      expect(fights[0]?.events).toHaveLength(4);
    });

    it('gives nothing if the raid did not hurt a boss', () => {
      expect(findFights(at(10, START), at(12, mageHitsImp))).toEqual([]);
    });
  });

  describe('players', () => {
    it('gives the raid, with the names that the log had before the pull', () => {
      const raid = [combatantInfo(MAGE, 1482), combatantInfo(WARLOCK, 1490)];
      expect(fightWith(raid, [hit(unit(MAGE), unit(WARLOCK))]).players).toEqual([
        { guid: MAGE, name: 'Ilvara-Dawnwhisper-Normal-EU', playerClass: 'Mage' },
        { guid: WARLOCK, name: 'Morthan-Duskweaver-Normal-EU', playerClass: 'Warlock' },
      ]);
    });

    it('names a player who only shielded another one', () => {
      const shielded = `SPELL_ABSORBED,${unit(BOSS)},${unit(MAGE)},${unit(WARLOCK)},2,"Shield",8,50,60,nil`;
      const { players } = fightWith([combatantInfo(WARLOCK, 1490), shielded]);
      expect(players).toMatchObject([{ guid: WARLOCK, name: 'Morthan-Duskweaver-Normal-EU' }]);
    });

    it.each([
      [1482, 'Mage'],
      [1483, undefined],
      [1484, 'Druid'],
      [1485, 'Hunter'],
      [1486, 'Paladin'],
      [1487, 'Priest'],
      [1488, 'Rogue'],
      [1489, 'Shaman'],
      [1490, 'Warlock'],
      [1491, 'Warrior'],
    ])('takes the class from the specialization %i', (specializationId, playerClass) => {
      const { players } = fightWith([combatantInfo(MAGE, specializationId)]);
      expect(players).toEqual([{ guid: MAGE, name: undefined, playerClass }]);
    });
  });

  describe('bosses', () => {
    it('gives those that the raid hurt, with their health at the end', () => {
      const { bosses } = fightWith([
        hit(unit(MAGE), unit(OTHER_BOSS), { health: 800 }),
        hit(unit(MAGE), unit(BOSS), { health: 700 }),
        hit(unit(MAGE), unit(OTHER_BOSS), { health: 600 }),
      ]);
      expect(bosses).toEqual([
        { guid: OTHER_BOSS, name: 'Ice Queen', health: 600, maxHealth: 1000 },
        { guid: BOSS, name: 'Frost Warden', health: 700, maxHealth: 1000 },
      ]);
    });

    it.each([
      ['an enemy of a lower level', hit(unit(MAGE), unit(IMP), { level: 62 })],
      ['an ally that the enemies hurt', hit(unit(IMP), unit(BOSS, '0xa18'))],
      ['a player with items of a high level', hit(unit(MAGE), unit(WARLOCK, '0x1240'))],
    ])('leaves out %s', (_, event) => {
      expect(fightWith([event]).bosses).toEqual([]);
    });
  });

  describe('owners', () => {
    const PET = 'Pet-0-5001-3052-41-165001-0100000001';
    const TOTEM = 'Creature-0-5001-3052-41-250004-00004D5E72';
    const TRAP = 'GameObject-0-5001-3052-41-180001-00004D5E73';

    it('finds the owner of a pet in its state', () => {
      const { owners } = fightWith([hit(unit(BOSS), unit(PET, '0x1112'), { owner: WARLOCK })]);
      expect([...owners]).toEqual([[PET, WARLOCK]]);
    });

    it.each([
      ['a totem', 'SPELL_SUMMON', TOTEM],
      ['a trap', 'SPELL_CREATE', TRAP],
    ])('knows who placed %s before the pull', (_, type, guid) => {
      const placed = `${type},${unit(MAGE)},${unit(guid)},1,"Placed",8`;
      const { owners } = fightWith([hit(unit(guid, '0x2112'), unit(BOSS))], [placed]);
      expect([...owners]).toEqual([[guid, MAGE]]);
    });

    it.each([
      [
        'casts a spell without being named',
        `SPELL_CAST_SUCCESS,${NOBODY},${NOBODY},1,"Zap",8,${state(TOTEM)}`,
      ],
      [
        'gave a shield to a target',
        `SPELL_ABSORBED,${unit(BOSS)},${unit(MAGE)},${unit(TOTEM)},2,"Shield",8,50,60,nil`,
      ],
    ])('knows the owner of a unit that only %s', (_, event) => {
      const placed = `SPELL_SUMMON,${unit(MAGE)},${unit(TOTEM)},1,"Placed",8`;
      expect([...fightWith([event], [placed]).owners]).toEqual([[TOTEM, MAGE]]);
    });

    it('knows who placed a totem whose aura was active at the pull', () => {
      const placed = `SPELL_SUMMON,${unit(WARLOCK)},${unit(TOTEM)},1,"Placed",8`;
      const given = aura('APPLIED', unit(TOTEM), unit(MAGE));
      const { owners } = fightWith([mageHitsBoss], [placed, given]);
      expect([...owners]).toEqual([[TOTEM, WARLOCK]]);
    });

    it('takes the player who controls an enemy for its owner', () => {
      const subjugated = aura('APPLIED', unit(WARLOCK), unit(IMP), 11726);
      const { owners } = fightWith([hit(unit(IMP, '0x1112'), unit(BOSS))], [subjugated]);
      expect([...owners]).toEqual([[IMP, WARLOCK]]);
    });

    it('never gives an owner to a player', () => {
      const controlled = aura('APPLIED', unit(WARLOCK), unit(MAGE), 10912);
      expect(fightWith([mageHitsBoss], [controlled]).owners.size).toBe(0);
    });

    it('leaves out the units that are not in the fight', () => {
      const placed = `SPELL_SUMMON,${unit(MAGE)},${unit(TOTEM)},1,"Placed",8`;
      expect(fightWith([mageHitsBoss], [placed]).owners.size).toBe(0);
    });
  });

  describe('auras', () => {
    const [mage, warlock] = [unit(MAGE), unit(WARLOCK)];

    it('gives those that were active at the pull, and who cast them', () => {
      const { auras } = fightWith(
        [mageHitsBoss],
        [
          aura('APPLIED', mage, mage, 1),
          aura('APPLIED', mage, mage, 2),
          aura('REMOVED', mage, mage, 1),
          aura('APPLIED', warlock, mage, 2),
        ],
      );
      expect(auras).toMatchObject([
        { spell: { id: 2 }, source: { guid: MAGE } },
        { spell: { id: 2 }, source: { guid: WARLOCK } },
      ]);
    });

    it('gives those that started before the recording', () => {
      const { auras } = fightWith([mageHitsBoss], [aura('REFRESH', mage, mage)]);
      expect(auras).toMatchObject([{ type: 'SPELL_AURA_REFRESH' }]);
    });

    it('gives those of the whole raid, but of nobody else outside of the fight', () => {
      const raid = [combatantInfo(WARLOCK, 1490)];
      const applied = [aura('APPLIED', mage, warlock), aura('APPLIED', mage, unit(IMP))];
      expect(fightWith(raid, applied).auras).toMatchObject([{ target: { guid: WARLOCK } }]);
    });

    it('leaves those that start during the fight to its events', () => {
      const fight = fightWith([aura('APPLIED', mage, mage)]);
      expect(fight.auras).toEqual([]);
      expect(types(fight)).toContain('SPELL_AURA_APPLIED');
    });

    it('knows how many times an aura is stacked, even after a refresh', () => {
      const { auras } = fightWith(
        [mageHitsBoss],
        [
          aura('APPLIED', mage, mage),
          `${aura('APPLIED_DOSE', mage, mage)},3`,
          aura('REFRESH', mage, mage),
        ],
      );
      expect(auras).toMatchObject([{ stacks: 3 }]);
    });

    it('knows what a shield can still absorb after a refresh', () => {
      const { auras } = fightWith(
        [mageHitsBoss],
        [`${aura('APPLIED', mage, mage)},100`, `${aura('REFRESH', mage, mage)},200`],
      );
      expect(auras).toMatchObject([{ type: 'SPELL_AURA_REFRESH', absorb: 200 }]);
    });

    it('ends the aura of a creature even if the log then names another one', () => {
      const [herald, otherHerald] = [unit(IMP), unit(OTHER_BOSS)];
      const { auras } = fightWith(
        [mageHitsBoss],
        [aura('APPLIED', herald, mage), aura('REMOVED', otherHerald, mage)],
      );
      expect(auras).toEqual([]);
    });
  });

  it('gives the raid markers that were on the ground at the pull', () => {
    const { markers } = fightWith(
      ['WORLD_MARKER_PLACED,3052,4,11.00,12.00'],
      [
        'WORLD_MARKER_PLACED,3052,0,1.00,2.00',
        'WORLD_MARKER_PLACED,3052,1,3.00,4.00',
        'WORLD_MARKER_PLACED,3052,2,5.00,6.00',
        'WORLD_MARKER_PLACED,2981,3,7.00,8.00',
        'WORLD_MARKER_PLACED,3052,1,9.00,10.00',
        'WORLD_MARKER_REMOVED,2',
      ],
    );
    expect(markers).toMatchObject([
      { marker: 0, x: 1, y: 2 },
      { marker: 1, x: 9, y: 10 },
    ]);
  });
});
