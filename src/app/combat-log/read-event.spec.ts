import { LogFormatError } from './log-fields';
import { readEvent } from './read-event';

// Every name and every identifier of a player or a creature in this file is invented.
const NOBODY = '0000000000000000,nil,0x80000000,0x80000000';

const MAGE = 'Player-5001-0A1B2C3D,"Ilvara-Dawnwhisper-Normal-EU",0x511,0x80000000';
const mage = {
  guid: 'Player-5001-0A1B2C3D',
  name: 'Ilvara-Dawnwhisper-Normal-EU',
  flags: 0x511,
  raidFlags: 0x80000000,
};

const BOSS = 'Creature-0-5001-3052-41-250001-00004D5E6F,"Frost Warden",0x10a48,0x80000080';
const boss = {
  guid: 'Creature-0-5001-3052-41-250001-00004D5E6F',
  name: 'Frost Warden',
  flags: 0x10a48,
  raidFlags: 0x80000080,
};

const FROSTBOLT = '25304,"Frostbolt",0x10';
const frostbolt = { id: 25304, name: 'Frostbolt', school: 16 };

/** This unit has two powers, so that several fields hold two values. */
const MAGE_STATE =
  'Player-5001-0A1B2C3D,0000000000000000,4100,5200,310,455,1980,0,0,250,3|4,26|5,100|5,25|5,1210.25,-310.50,0,3.1416,60';
const mageState = {
  guid: 'Player-5001-0A1B2C3D',
  health: 4100,
  maxHealth: 5200,
  absorb: 250,
  // Energy, without the cost of 25.
  powerType: 3,
  power: 1,
  powerCost: 25,
  maxPower: 100,
  // What the cast cost of the other power.
  comboPoints: 5,
  x: 1210.25,
  y: -310.5,
  facing: 3.1416,
  level: 60,
};

const BOSS_STATE =
  'Creature-0-5001-3052-41-250001-00004D5E6F,0000000000000000,98000,120000,0,0,4500,0,0,0,1,50,1000,0,1198.00,-302.75,0,0.7854,63';
const bossState = {
  guid: 'Creature-0-5001-3052-41-250001-00004D5E6F',
  health: 98000,
  maxHealth: 120000,
  absorb: 0,
  powerType: 1,
  power: 50,
  powerCost: 0,
  maxPower: 1000,
  x: 1198,
  y: -302.75,
  facing: 0.7854,
  level: 63,
};

/** Reads an event that happened on December 24, 2026 at 20:30:15.250 in UTC+1. */
function read(fields: string) {
  const { time, ...event } = readEvent(`12/24/2026 20:30:15.2501  ${fields}`);
  expect(time).toBe(Date.UTC(2026, 11, 24, 19, 30, 15, 250));
  return event;
}

describe('readEvent', () => {
  it.each([
    ['12/24/2026 20:30:15.2501', '2026-12-24T19:30:15.250Z'],
    ['7/4/2027 01:05:09.0072', '2027-07-03T23:05:09.007Z'],
    ['1/1/2027 00:10:00.500-5', '2027-01-01T05:10:00.500Z'],
    ['1/1/2027 00:10:00.5005.5', '2026-12-31T18:40:00.500Z'],
    ['2/29/2028 9:59:59.9990', '2028-02-29T09:59:59.999Z'],
  ])('reads the time %s, which ends with the distance to UTC', (text, expected) => {
    const { time } = readEvent(`${text}  WORLD_MARKER_REMOVED,3`);
    expect(new Date(time).toISOString()).toBe(expected);
  });

  describe('damage', () => {
    it.each([
      'SPELL_DAMAGE',
      'SPELL_PERIODIC_DAMAGE',
      'RANGE_DAMAGE',
      'DAMAGE_SHIELD',
      'DAMAGE_SPLIT',
    ])('reads %s', (type) => {
      const amounts = '1500,900,200,16,30,20,10,1,nil,nil,ST';
      expect(read(`${type},${MAGE},${BOSS},${FROSTBOLT},${BOSS_STATE},${amounts}`)).toEqual({
        kind: 'damage',
        type,
        source: mage,
        target: boss,
        spell: frostbolt,
        state: bossState,
        amount: 1500,
        baseAmount: 900,
        overkill: 200,
        school: 16,
        resisted: 30,
        blocked: 20,
        absorbed: 10,
        critical: true,
        glancing: false,
        crushing: false,
        area: false,
      });
    });

    it('reads damage from nobody that hits an area', () => {
      const amounts = '40,60,-1,4,0,0,0,nil,nil,nil,AOE';
      const fields = `SPELL_DAMAGE,${NOBODY},${MAGE},${FROSTBOLT},${MAGE_STATE},${amounts}`;
      expect(read(fields)).toMatchObject({
        source: undefined,
        target: mage,
        overkill: 0,
        critical: false,
        area: true,
      });
    });

    it.each([
      ['SWING_DAMAGE', 'damage', BOSS_STATE, bossState],
      ['SWING_DAMAGE_LANDED', 'damageLanded', MAGE_STATE, mageState],
    ])('reads %s', (type, kind, stateFields, state) => {
      const amounts = '2100,3000,-1,1,0,150,250,nil,1,1';
      expect(read(`${type},${BOSS},${MAGE},${stateFields},${amounts}`)).toEqual({
        kind,
        type,
        source: boss,
        target: mage,
        state,
        amount: 2100,
        baseAmount: 3000,
        overkill: 0,
        school: 1,
        resisted: 0,
        blocked: 150,
        absorbed: 250,
        critical: false,
        glancing: true,
        crushing: true,
      });
    });

    it('reads ENVIRONMENTAL_DAMAGE', () => {
      const amounts = 'Falling,800,800,-1,1,0,0,0,nil,nil,nil';
      expect(read(`ENVIRONMENTAL_DAMAGE,${NOBODY},${MAGE},${MAGE_STATE},${amounts}`)).toEqual({
        kind: 'damage',
        type: 'ENVIRONMENTAL_DAMAGE',
        target: mage,
        state: mageState,
        environment: 'Falling',
        amount: 800,
        baseAmount: 800,
        overkill: 0,
        school: 1,
        resisted: 0,
        blocked: 0,
        absorbed: 0,
        critical: false,
        glancing: false,
        crushing: false,
      });
    });

    it.each(['SPELL_MISSED', 'SPELL_PERIODIC_MISSED', 'DAMAGE_SHIELD_MISSED'])(
      'reads %s',
      (type) => {
        const start = `${type},${MAGE},${BOSS},${FROSTBOLT}`;
        const miss = { kind: 'miss', type, source: mage, target: boss, spell: frostbolt };
        expect(read(`${start},IMMUNE,nil,ST`)).toEqual({
          ...miss,
          missType: 'IMMUNE',
          amount: 0,
          area: false,
        });
        expect(read(`${start},RESIST,nil,120,AOE`)).toEqual({
          ...miss,
          missType: 'RESIST',
          amount: 120,
          area: true,
        });
        expect(read(`${start},ABSORB,nil,509,565,1,ST`)).toEqual({
          ...miss,
          missType: 'ABSORB',
          amount: 509,
          critical: true,
          area: false,
        });
      },
    );

    it.each([
      ['RANGE_MISSED', `,${FROSTBOLT}`, frostbolt],
      ['SWING_MISSED', '', undefined],
    ])('reads %s, which does not tell whether it hits an area', (type, spellFields, spell) => {
      const start = `${type},${MAGE},${BOSS}${spellFields}`;
      const miss = { kind: 'miss', type, source: mage, target: boss, spell };
      expect(read(`${start},DODGE,1`)).toEqual({ ...miss, missType: 'DODGE', amount: 0 });
      expect(read(`${start},BLOCK,nil,41`)).toEqual({ ...miss, missType: 'BLOCK', amount: 41 });
      expect(read(`${start},ABSORB,nil,294,968,nil`)).toEqual({
        ...miss,
        missType: 'ABSORB',
        amount: 294,
        critical: false,
      });
    });

    it('reads SPELL_ABSORBED for a spell and for a melee hit', () => {
      const end = `${MAGE},10193,"Mana Shield",0x40,190,2229,1`;
      const absorb = {
        kind: 'absorb',
        type: 'SPELL_ABSORBED',
        source: boss,
        target: mage,
        shieldSource: mage,
        shield: { id: 10193, name: 'Mana Shield', school: 64 },
        amount: 190,
        baseAmount: 2229,
        critical: true,
      };
      expect(read(`SPELL_ABSORBED,${BOSS},${MAGE},${FROSTBOLT},${end}`)).toEqual({
        ...absorb,
        spell: frostbolt,
      });
      expect(read(`SPELL_ABSORBED,${BOSS},${MAGE},${end}`)).toEqual(absorb);
    });

    it('reads SPELL_ABSORBED for a shield from nobody', () => {
      const end = `${NOBODY},10193,"Mana Shield",0x40,190,2229,nil`;
      expect(read(`SPELL_ABSORBED,${BOSS},${MAGE},${end}`)).toMatchObject({
        spell: undefined,
        shieldSource: undefined,
        shield: { id: 10193 },
        amount: 190,
      });
    });
  });

  it.each(['SPELL_HEAL', 'SPELL_PERIODIC_HEAL'])('reads %s', (type) => {
    const fields = `${type},${MAGE},${MAGE},${FROSTBOLT},${MAGE_STATE},900,900,350,15,1`;
    expect(read(fields)).toEqual({
      kind: 'heal',
      type,
      source: mage,
      target: mage,
      spell: frostbolt,
      state: mageState,
      amount: 900,
      overhealing: 350,
      absorbed: 15,
      critical: true,
    });
  });

  it.each(['SPELL_ENERGIZE', 'SPELL_PERIODIC_ENERGIZE'])('reads %s', (type) => {
    const fields = `${type},${MAGE},${MAGE},${FROSTBOLT},${MAGE_STATE},108.0000,12.0000,0,3662`;
    expect(read(fields)).toEqual({
      kind: 'energize',
      type,
      source: mage,
      target: mage,
      spell: frostbolt,
      state: mageState,
      amount: 108,
      overenergize: 12,
      powerType: 0,
      maxPower: 3662,
    });
  });

  it.each([
    ['SPELL_DRAIN', 0],
    ['SPELL_LEECH', 1500],
  ])('reads %s', (type, gained) => {
    const amounts = `750,0,${gained.toString()},6813`;
    expect(read(`${type},${BOSS},${MAGE},${FROSTBOLT},${MAGE_STATE},${amounts}`)).toEqual({
      kind: 'drain',
      type,
      source: boss,
      target: mage,
      spell: frostbolt,
      state: mageState,
      amount: 750,
      powerType: 0,
      gained,
      maxPower: 6813,
    });
  });

  describe('casts', () => {
    it('reads SPELL_CAST_START', () => {
      expect(read(`SPELL_CAST_START,${MAGE},${NOBODY},${FROSTBOLT}`)).toEqual({
        kind: 'castStart',
        type: 'SPELL_CAST_START',
        source: mage,
        spell: frostbolt,
      });
    });

    it('reads SPELL_CAST_SUCCESS with and without a target', () => {
      const end = `${FROSTBOLT},${MAGE_STATE}`;
      const cast = {
        kind: 'cast',
        type: 'SPELL_CAST_SUCCESS',
        source: mage,
        spell: frostbolt,
        state: mageState,
      };
      expect(read(`SPELL_CAST_SUCCESS,${MAGE},${BOSS},${end}`)).toEqual({ ...cast, target: boss });
      expect(read(`SPELL_CAST_SUCCESS,${MAGE},${NOBODY},${end}`)).toEqual(cast);
    });

    it('does not take what a cast costs of another power for combo points', () => {
      const state = MAGE_STATE.replace('3|4', '3|0');
      expect(read(`SPELL_CAST_SUCCESS,${MAGE},${NOBODY},${FROSTBOLT},${state}`)).toMatchObject({
        state: { power: 1, comboPoints: undefined },
      });
    });

    it('knows that a cast cannot cost more than there is', () => {
      const state = MAGE_STATE.replace('26|5', '20|5');
      expect(read(`SPELL_CAST_SUCCESS,${MAGE},${NOBODY},${FROSTBOLT},${state}`)).toMatchObject({
        state: { power: 0, powerCost: 20 },
      });
    });

    it('reads SPELL_CAST_FAILED', () => {
      const fields = `SPELL_CAST_FAILED,${MAGE},${NOBODY},${FROSTBOLT},"Not enough mana, yet"`;
      expect(read(fields)).toEqual({
        kind: 'castFailed',
        type: 'SPELL_CAST_FAILED',
        source: mage,
        spell: frostbolt,
        reason: 'Not enough mana, yet',
      });
    });
  });

  describe('auras', () => {
    const spellUse = { source: mage, target: boss, spell: frostbolt };

    it.each(['SPELL_AURA_APPLIED', 'SPELL_AURA_REFRESH', 'SPELL_AURA_REMOVED'])(
      'reads %s',
      (type) => {
        const start = `${type},${MAGE},${BOSS},${FROSTBOLT}`;
        const aura = { kind: 'aura', type, ...spellUse };
        expect(read(`${start},DEBUFF`)).toEqual({ ...aura, auraType: 'DEBUFF' });
        expect(read(`${start},BUFF,430`)).toEqual({ ...aura, auraType: 'BUFF', absorb: 430 });
      },
    );

    it.each(['SPELL_AURA_APPLIED_DOSE', 'SPELL_AURA_REMOVED_DOSE'])('reads %s', (type) => {
      expect(read(`${type},${MAGE},${BOSS},${FROSTBOLT},DEBUFF,3`)).toEqual({
        kind: 'aura',
        type,
        ...spellUse,
        auraType: 'DEBUFF',
        stacks: 3,
      });
    });

    it('reads SPELL_AURA_BROKEN', () => {
      expect(read(`SPELL_AURA_BROKEN,${MAGE},${BOSS},${FROSTBOLT},DEBUFF`)).toEqual({
        kind: 'auraBroken',
        type: 'SPELL_AURA_BROKEN',
        ...spellUse,
        auraType: 'DEBUFF',
      });
    });

    it('reads SPELL_AURA_BROKEN_SPELL', () => {
      const end = '10,"Blizzard",16,DEBUFF';
      expect(read(`SPELL_AURA_BROKEN_SPELL,${MAGE},${BOSS},${FROSTBOLT},${end}`)).toEqual({
        kind: 'auraBroken',
        type: 'SPELL_AURA_BROKEN_SPELL',
        ...spellUse,
        breakingSpell: { id: 10, name: 'Blizzard', school: 16 },
        auraType: 'DEBUFF',
      });
    });

    it('reads SPELL_DISPEL', () => {
      const end = '1289531,"Blooming Rot",32,DEBUFF';
      expect(read(`SPELL_DISPEL,${MAGE},${BOSS},${FROSTBOLT},${end}`)).toEqual({
        kind: 'dispel',
        type: 'SPELL_DISPEL',
        ...spellUse,
        removedAura: { id: 1289531, name: 'Blooming Rot', school: 32 },
        auraType: 'DEBUFF',
      });
    });

    it('reads SPELL_DISPEL_FAILED', () => {
      const end = '1289531,"Blooming Rot",32';
      expect(read(`SPELL_DISPEL_FAILED,${MAGE},${BOSS},${FROSTBOLT},${end}`)).toEqual({
        kind: 'dispelFailed',
        type: 'SPELL_DISPEL_FAILED',
        ...spellUse,
        aura: { id: 1289531, name: 'Blooming Rot', school: 32 },
      });
    });
  });

  describe('other spells', () => {
    const spellUse = { source: mage, target: boss, spell: frostbolt };

    it.each([
      ['SPELL_SUMMON', 'summon'],
      ['SPELL_CREATE', 'create'],
      ['SPELL_RESURRECT', 'resurrect'],
    ])('reads %s', (type, kind) => {
      expect(read(`${type},${MAGE},${BOSS},${FROSTBOLT}`)).toEqual({ kind, type, ...spellUse });
    });

    it('reads SPELL_INTERRUPT', () => {
      expect(read(`SPELL_INTERRUPT,${MAGE},${BOSS},${FROSTBOLT},1289530,"Wrath",8`)).toEqual({
        kind: 'interrupt',
        type: 'SPELL_INTERRUPT',
        ...spellUse,
        interruptedSpell: { id: 1289530, name: 'Wrath', school: 8 },
      });
    });

    it('reads SPELL_EXTRA_ATTACKS', () => {
      expect(read(`SPELL_EXTRA_ATTACKS,${MAGE},${BOSS},${FROSTBOLT},2`)).toEqual({
        kind: 'extraAttacks',
        type: 'SPELL_EXTRA_ATTACKS',
        ...spellUse,
        count: 2,
      });
    });

    it('reads SPELL_INSTAKILL', () => {
      expect(read(`SPELL_INSTAKILL,${MAGE},${BOSS},${FROSTBOLT},0`)).toEqual({
        kind: 'instakill',
        type: 'SPELL_INSTAKILL',
        ...spellUse,
        feigned: false,
      });
    });

    it.each(['ENCHANT_APPLIED', 'ENCHANT_REMOVED'])('reads %s', (type) => {
      expect(read(`${type},${MAGE},${MAGE},"Frost Oil",3829,"Dagger, Sharp"`)).toEqual({
        kind: 'enchant',
        type,
        source: mage,
        target: mage,
        enchantName: 'Frost Oil',
        itemId: 3829,
        itemName: 'Dagger, Sharp',
      });
    });
  });

  it.each([
    ['UNIT_DIED', 'death', NOBODY, undefined],
    ['UNIT_DESTROYED', 'death', NOBODY, undefined],
    ['PARTY_KILL', 'kill', MAGE, mage],
  ])('reads %s', (type, kind, sourceFields, source) => {
    const death = { kind, type, source, target: boss };
    expect(read(`${type},${sourceFields},${BOSS},0`)).toEqual({ ...death, feigned: false });
    expect(read(`${type},${sourceFields},${BOSS},1`)).toEqual({ ...death, feigned: true });
  });

  describe('encounters and places', () => {
    it('reads COMBATANT_INFO', () => {
      const statistics = Array.from({ length: 21 }, (_, index) => index + 100).join();
      const talents = '[(104955,129615,1),(104922,129582,5)]';
      const gear =
        '[(252485,61,(),(),()),(0,0,(),(),()),(275736,62,(925,0,0),(6654,13575),()),(1234,63,(0,2628,0),(),())]';
      const auras = '[Player-5001-0A1B2C3D,10157,1,Player-5001-0F0E0D0C,21850,1]';
      const start = `COMBATANT_INFO,Player-5001-0A1B2C3D,1,${statistics},1980,1482,${talents}`;
      const info = {
        kind: 'combatantInfo',
        type: 'COMBATANT_INFO',
        playerGuid: 'Player-5001-0A1B2C3D',
        specializationId: 1482,
        talents: [
          { nodeId: 104955, rank: 1 },
          { nodeId: 104922, rank: 5 },
        ],
        gear: [
          { itemId: 252485, itemLevel: 61 },
          undefined,
          { itemId: 275736, itemLevel: 62, enchantId: 925 },
          { itemId: 1234, itemLevel: 63, temporaryEnchantId: 2628 },
        ],
      };
      expect(read(`${start},(0,0,0,0),${gear},${auras},1,0,0,0`)).toEqual({
        ...info,
        auras: [
          { casterGuid: 'Player-5001-0A1B2C3D', spellId: 10157 },
          { casterGuid: 'Player-5001-0F0E0D0C', spellId: 21850 },
        ],
      });
      expect(read(`${start},(0,0,0,0),${gear},[],1,0,0,0`)).toEqual({ ...info, auras: [] });
    });

    it('reads COMBATANT_INFO of a player without any talent or item', () => {
      const statistics = Array.from({ length: 22 }, () => 0).join();
      const start = `COMBATANT_INFO,Player-5001-0A1B2C3D,1,${statistics},1482`;
      expect(read(`${start},[],(0,0,0,0),[],[],1,0,0,0`)).toMatchObject({ talents: [], gear: [] });
    });

    it('reads ENCOUNTER_START', () => {
      expect(read('ENCOUNTER_START,3999,"Frost Warden",243,10,3052')).toEqual({
        kind: 'encounterStart',
        type: 'ENCOUNTER_START',
        encounterId: 3999,
        name: 'Frost Warden',
        difficultyId: 243,
        groupSize: 10,
        instanceId: 3052,
      });
    });

    it.each([
      ['1', true],
      ['0', false],
    ])('reads ENCOUNTER_END with the result %s', (result, kill) => {
      expect(read(`ENCOUNTER_END,3999,"Frost Warden",243,10,${result},187648`)).toEqual({
        kind: 'encounterEnd',
        type: 'ENCOUNTER_END',
        encounterId: 3999,
        name: 'Frost Warden',
        difficultyId: 243,
        groupSize: 10,
        kill,
        duration: 187648,
      });
    });

    it('reads ZONE_CHANGE', () => {
      expect(read('ZONE_CHANGE,3052,"Barrow Deeps",243')).toEqual({
        kind: 'zoneChange',
        type: 'ZONE_CHANGE',
        instanceId: 3052,
        name: 'Barrow Deeps',
        difficultyId: 243,
      });
    });

    it('reads MAP_CHANGE', () => {
      const borders = '1500.250000,-900.000000,3200.500000,-400.125000';
      expect(read(`MAP_CHANGE,1452,"Winterspring",${borders}`)).toEqual({
        kind: 'mapChange',
        type: 'MAP_CHANGE',
        mapId: 1452,
        name: 'Winterspring',
        north: 1500.25,
        south: -900,
        west: 3200.5,
        east: -400.125,
      });
    });

    it('reads WORLD_MARKER_PLACED and WORLD_MARKER_REMOVED', () => {
      expect(read('WORLD_MARKER_PLACED,3052,7,1198.50,-302.75')).toEqual({
        kind: 'worldMarkerPlaced',
        type: 'WORLD_MARKER_PLACED',
        instanceId: 3052,
        marker: 7,
        x: 1198.5,
        y: -302.75,
      });
      expect(read('WORLD_MARKER_REMOVED,7')).toEqual({
        kind: 'worldMarkerRemoved',
        type: 'WORLD_MARKER_REMOVED',
        marker: 7,
      });
    });

    it('reads COMBAT_LOG_VERSION', () => {
      const end = 'BUILD_VERSION,1.60.1,PROJECT_ID,18';
      const header = {
        kind: 'header',
        type: 'COMBAT_LOG_VERSION',
        version: 22,
        gameVersion: '1.60.1',
        projectId: 18,
      };
      expect(read(`COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,${end}`)).toEqual({
        ...header,
        advanced: true,
      });
      expect(read(`COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,0,${end}`)).toEqual({
        ...header,
        advanced: false,
      });
    });
  });

  it.each([
    '2/29/2027 20:30:15.2501',
    '4/31/2027 20:30:15.2501',
    '1/0/2027 20:30:15.2501',
    '13/1/2027 20:30:15.2501',
    '1/1/2027 24:30:15.2501',
    '1/1/2027 20:60:15.2501',
    '1/1/2027 20:30:60.2501',
    '1/1/2027 20:30:15.250100',
  ])('refuses the time %s', (text) => {
    expect(() => readEvent(`${text}  WORLD_MARKER_REMOVED,3`)).toThrow(LogFormatError);
  });

  it.each([
    ['an unknown event', '12/24/2026 20:30:15.2501  SPELL_JUGGLED,1'],
    ['a line that is cut', '12/24/2026 20:30:15.2501  WORLD_MARKER_PLACED,3052,7,1198.50'],
    ['a field too many', '12/24/2026 20:30:15.2501  WORLD_MARKER_REMOVED,7,1'],
    ['a comma too many', '12/24/2026 20:30:15.2501  WORLD_MARKER_REMOVED,7,'],
    ['a field of another type', '12/24/2026 20:30:15.2501  WORLD_MARKER_REMOVED,nil'],
    ['a spell without a target', `12/24/2026 20:30:15.2501  UNIT_DIED,${MAGE},${NOBODY},0`],
    ['another format for the time', '12/24 20:30:15.250  WORLD_MARKER_REMOVED,7'],
    ['a line without a time', 'WORLD_MARKER_REMOVED,7'],
    ['an empty line', ''],
  ])('refuses %s', (_, line) => {
    expect(() => readEvent(line)).toThrow(LogFormatError);
  });
});
