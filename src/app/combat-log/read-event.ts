import type {
  AuraEvent,
  AuraType,
  CombatantInfoEvent,
  DamageEvent,
  DrainEvent,
  EnchantEvent,
  EnergizeEvent,
  Environment,
  EventType,
  GearItem,
  HealEvent,
  LogEvent,
  MissEvent,
  MissType,
  Spell,
  Talent,
  Unit,
  UnitState,
} from './log-event';
import { LogFields, LogFormatError } from './log-fields';

const NO_GUID = '0000000000000000';

const MILLISECONDS_PER_HOUR = 3_600_000;

/** Their type, as in `EnergizeEvent`. */
const COMBO_POINTS = 4;

/** The local time, then its distance to UTC in hours: `12/24/2026 20:30:15.2501` is in UTC+1. */
const TIME =
  /^(0?[1-9]|1[0-2])\/(\d\d?)\/(\d{4}) ([01]?\d|2[0-3]):([0-5]\d):([0-5]\d)\.(\d{3})(-?\d\d?(?:\.\d+)?)$/;

const AURA_TYPES: readonly AuraType[] = ['BUFF', 'DEBUFF'];

const ENVIRONMENTS: readonly Environment[] = [
  'Drowning',
  'Falling',
  'Fatigue',
  'Fire',
  'Lava',
  'Slime',
];

const MISS_TYPES: readonly MissType[] = [
  'ABSORB',
  'BLOCK',
  'DEFLECT',
  'DODGE',
  'EVADE',
  'IMMUNE',
  'MISS',
  'PARRY',
  'REFLECT',
  'RESIST',
];

/** What comes before the fields of an event. */
interface Head<T extends EventType> {
  type: T;
  time: number;
}

type Reader<T extends EventType> = (head: Head<T>, fields: LogFields) => LogEvent;

/**
 * How to read each type of event.
 *
 * Reading a field moves on to the next one. So the properties of an event must stay in the order in
 * which the log has them.
 */
const READERS: { readonly [T in EventType]: Reader<T> } = {
  SPELL_DAMAGE: readSpellDamage,
  SPELL_PERIODIC_DAMAGE: readSpellDamage,
  RANGE_DAMAGE: readSpellDamage,
  DAMAGE_SHIELD: readSpellDamage,
  DAMAGE_SPLIT: readSpellDamage,
  SWING_DAMAGE: (head, fields) => ({
    ...head,
    kind: 'damage',
    ...readUnits(fields),
    state: readState(fields),
    ...readDamage(fields),
  }),
  SWING_DAMAGE_LANDED: (head, fields) => ({
    ...head,
    kind: 'damageLanded',
    ...readUnits(fields),
    state: readState(fields),
    ...readDamage(fields),
  }),
  ENVIRONMENTAL_DAMAGE: (head, fields) => ({
    ...head,
    kind: 'damage',
    ...readUnits(fields),
    state: readState(fields),
    environment: fields.oneOf(ENVIRONMENTS),
    ...readDamage(fields),
  }),
  SPELL_HEAL: readHeal,
  SPELL_PERIODIC_HEAL: readHeal,
  SPELL_ABSORBED: (head, fields) => ({
    ...head,
    kind: 'absorb',
    ...readUnits(fields),
    // A melee hit has no spell, so the GUID of the shield's source comes next. It never starts with
    // one of these digits: it starts with a letter, or it only has zeros when the source is unknown.
    spell: /[1-9]/.test(fields.peek()) ? readSpell(fields) : undefined,
    shieldSource: readUnit(fields),
    shield: readSpell(fields),
    amount: fields.number(),
    baseAmount: fields.number(),
    critical: fields.flag(),
  }),
  SPELL_MISSED: readSpellMiss,
  SPELL_PERIODIC_MISSED: readSpellMiss,
  DAMAGE_SHIELD_MISSED: readSpellMiss,
  RANGE_MISSED: (head, fields) => ({
    ...head,
    kind: 'miss',
    ...readSpellUse(fields),
    ...readMiss(fields),
  }),
  SWING_MISSED: (head, fields) => ({
    ...head,
    kind: 'miss',
    ...readUnits(fields),
    ...readMiss(fields),
  }),
  SPELL_ENERGIZE: readEnergize,
  SPELL_PERIODIC_ENERGIZE: readEnergize,
  SPELL_DRAIN: readDrain,
  SPELL_LEECH: readDrain,
  SPELL_CAST_START: (head, fields) => ({
    ...head,
    kind: 'castStart',
    source: readUnit(fields),
    // The target, which the log never gives.
    spell: readSpell(fields.skip(4)),
  }),
  SPELL_CAST_SUCCESS: (head, fields) => ({
    ...head,
    kind: 'cast',
    source: readUnit(fields),
    target: readUnit(fields),
    spell: readSpell(fields),
    state: readState(fields),
  }),
  SPELL_CAST_FAILED: (head, fields) => ({
    ...head,
    kind: 'castFailed',
    source: readUnit(fields),
    // The target, which the log never gives.
    spell: readSpell(fields.skip(4)),
    reason: fields.text(),
  }),
  SPELL_AURA_APPLIED: readAura,
  SPELL_AURA_REFRESH: readAura,
  SPELL_AURA_REMOVED: readAura,
  SPELL_AURA_APPLIED_DOSE: readAuraDose,
  SPELL_AURA_REMOVED_DOSE: readAuraDose,
  SPELL_AURA_BROKEN: (head, fields) => ({
    ...head,
    kind: 'auraBroken',
    ...readSpellUse(fields),
    auraType: fields.oneOf(AURA_TYPES),
  }),
  SPELL_AURA_BROKEN_SPELL: (head, fields) => ({
    ...head,
    kind: 'auraBroken',
    ...readSpellUse(fields),
    breakingSpell: readSpell(fields),
    auraType: fields.oneOf(AURA_TYPES),
  }),
  SPELL_DISPEL: (head, fields) => ({
    ...head,
    kind: 'dispel',
    ...readSpellUse(fields),
    removedAura: readSpell(fields),
    auraType: fields.oneOf(AURA_TYPES),
  }),
  SPELL_DISPEL_FAILED: (head, fields) => ({
    ...head,
    kind: 'dispelFailed',
    ...readSpellUse(fields),
    aura: readSpell(fields),
  }),
  SPELL_INTERRUPT: (head, fields) => ({
    ...head,
    kind: 'interrupt',
    ...readSpellUse(fields),
    interruptedSpell: readSpell(fields),
  }),
  SPELL_SUMMON: (head, fields) => ({ ...head, kind: 'summon', ...readSpellUse(fields) }),
  SPELL_CREATE: (head, fields) => ({ ...head, kind: 'create', ...readSpellUse(fields) }),
  SPELL_RESURRECT: (head, fields) => ({ ...head, kind: 'resurrect', ...readSpellUse(fields) }),
  SPELL_INSTAKILL: (head, fields) => ({
    ...head,
    kind: 'instakill',
    ...readSpellUse(fields),
    feigned: fields.flag(),
  }),
  SPELL_EXTRA_ATTACKS: (head, fields) => ({
    ...head,
    kind: 'extraAttacks',
    ...readSpellUse(fields),
    count: fields.number(),
  }),
  ENCHANT_APPLIED: readEnchant,
  ENCHANT_REMOVED: readEnchant,
  UNIT_DIED: (head, fields) => ({ ...head, kind: 'death', ...readDeath(fields) }),
  UNIT_DESTROYED: (head, fields) => ({ ...head, kind: 'death', ...readDeath(fields) }),
  PARTY_KILL: (head, fields) => ({ ...head, kind: 'kill', ...readDeath(fields) }),
  COMBATANT_INFO: readCombatantInfo,
  ENCOUNTER_START: (head, fields) => ({
    ...head,
    kind: 'encounterStart',
    encounterId: fields.number(),
    name: fields.text(),
    difficultyId: fields.number(),
    groupSize: fields.number(),
    instanceId: fields.number(),
  }),
  ENCOUNTER_END: (head, fields) => ({
    ...head,
    kind: 'encounterEnd',
    encounterId: fields.number(),
    name: fields.text(),
    difficultyId: fields.number(),
    groupSize: fields.number(),
    kill: fields.flag(),
    duration: fields.number(),
  }),
  ZONE_CHANGE: (head, fields) => ({
    ...head,
    kind: 'zoneChange',
    instanceId: fields.number(),
    name: fields.text(),
    difficultyId: fields.number(),
  }),
  MAP_CHANGE: (head, fields) => ({
    ...head,
    kind: 'mapChange',
    mapId: fields.number(),
    name: fields.text(),
    north: fields.number(),
    south: fields.number(),
    west: fields.number(),
    east: fields.number(),
  }),
  WORLD_MARKER_PLACED: (head, fields) => ({
    ...head,
    kind: 'worldMarkerPlaced',
    instanceId: fields.number(),
    marker: fields.number(),
    x: fields.number(),
    y: fields.number(),
  }),
  WORLD_MARKER_REMOVED: (head, fields) => ({
    ...head,
    kind: 'worldMarkerRemoved',
    marker: fields.number(),
  }),
  COMBAT_LOG_VERSION: (head, fields) => ({
    ...head,
    kind: 'header',
    version: fields.number(),
    // Each of the next values comes after its name.
    advanced: fields.skip(1).flag(),
    gameVersion: fields.skip(1).next(),
    projectId: fields.skip(1).number(),
  }),
};

/** Reads a line of the log. Throws a `LogFormatError` if the line does not have a known format. */
export function readEvent(line: string): LogEvent {
  const timeEnd = line.indexOf('  ');
  const fields = new LogFields(line, timeEnd + 2);
  const type = fields.next();
  if (!isEventType(type)) {
    throw new LogFormatError(`Unknown event ${type}`);
  }
  const event = readFields({ type, time: readTime(line.slice(0, timeEnd)) }, fields);
  fields.end();
  return event;
}

function isEventType(type: string): type is EventType {
  return Object.hasOwn(READERS, type);
}

function readFields<T extends EventType>(head: Head<T>, fields: LogFields): LogEvent {
  return READERS[head.type](head, fields);
}

function readTime(text: string): number {
  const match = TIME.exec(text);
  if (!match) {
    throw new LogFormatError(`Expected a time instead of ${text}`);
  }
  const [month, day, year, hour, minute, second, millisecond, utcOffset] = match
    .slice(1)
    .map(Number) as [number, number, number, number, number, number, number, number];
  const localTime = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
  // A day that the month does not have would count as one of the next month.
  if (new Date(localTime).getUTCDate() !== day) {
    throw new LogFormatError(`Expected a date instead of ${text}`);
  }
  return localTime - utcOffset * MILLISECONDS_PER_HOUR;
}

function readUnit(fields: LogFields): Unit | undefined {
  const guid = fields.next();
  if (guid === NO_GUID) {
    fields.skip(3);
    return undefined;
  }
  return { guid, name: fields.text(), flags: fields.number(), raidFlags: fields.number() };
}

function readUnits(fields: LogFields) {
  const source = readUnit(fields);
  const target = readUnit(fields);
  if (!target) {
    throw new LogFormatError('The target is missing');
  }
  return { source, target };
}

function readSpell(fields: LogFields): Spell {
  return { id: fields.number(), name: fields.text(), school: fields.number() };
}

function readSpellUse(fields: LogFields) {
  return { ...readUnits(fields), spell: readSpell(fields) };
}

function readState(fields: LogFields): UnitState {
  return {
    guid: fields.next(),
    ownerGuid: readGuid(fields),
    health: fields.number(),
    maxHealth: fields.number(),
    // Attack power, spell power, armor and two fields that are always 0.
    absorb: fields.skip(5).number(),
    ...readPower(fields),
    x: fields.number(),
    y: fields.number(),
    // The map, which is always 0 in a raid.
    facing: fields.skip(1).number(),
    level: fields.number(),
  };
}

/** A unit with two powers has both in each field, such as `3|4` for the types. */
function readPower(fields: LogFields) {
  const [types, powers, maxPowers, costs] = [
    fields.numbers(),
    fields.numbers(),
    fields.numbers(),
    fields.numbers(),
  ];
  const [powerType, power, maxPower, cost] = [types[0], powers[0], maxPowers[0], costs[0]];
  const points = costs[types.indexOf(COMBO_POINTS)] ?? 0;
  return {
    powerType,
    power: Math.max(0, power - cost),
    powerCost: Math.min(power, cost),
    maxPower,
    comboPoints: points > 0 ? points : undefined,
  };
}

function readGuid(fields: LogFields): string | undefined {
  const guid = fields.next();
  return guid === NO_GUID ? undefined : guid;
}

function readSpellDamage(head: Head<DamageEvent['type']>, fields: LogFields): DamageEvent {
  return {
    ...head,
    kind: 'damage',
    ...readSpellUse(fields),
    state: readState(fields),
    ...readDamage(fields),
    area: readArea(fields),
  };
}

function readDamage(fields: LogFields) {
  return {
    amount: fields.number(),
    baseAmount: fields.number(),
    // The log writes -1 when there is none.
    overkill: Math.max(0, fields.number()),
    school: fields.number(),
    resisted: fields.number(),
    blocked: fields.number(),
    absorbed: fields.number(),
    critical: fields.flag(),
    glancing: fields.flag(),
    crushing: fields.flag(),
  };
}

function readArea(fields: LogFields): boolean {
  return fields.oneOf(['ST', 'AOE']) === 'AOE';
}

function readHeal(head: Head<HealEvent['type']>, fields: LogFields): HealEvent {
  return {
    ...head,
    kind: 'heal',
    ...readSpellUse(fields),
    state: readState(fields),
    amount: fields.number(),
    // The log gives the amount twice.
    overhealing: fields.skip(1).number(),
    absorbed: fields.number(),
    critical: fields.flag(),
  };
}

function readSpellMiss(head: Head<MissEvent['type']>, fields: LogFields): MissEvent {
  return {
    ...head,
    kind: 'miss',
    ...readSpellUse(fields),
    ...readMiss(fields),
    area: readArea(fields),
  };
}

function readMiss(fields: LogFields) {
  const missType = fields.oneOf(MISS_TYPES);
  // Whether it was the weapon in the left hand.
  fields.skip(1);
  if (missType === 'ABSORB') {
    const amount = fields.number();
    // The amount before any change.
    return { missType, amount, critical: fields.skip(1).flag() };
  }
  const amount = missType === 'BLOCK' || missType === 'RESIST' ? fields.number() : 0;
  return { missType, amount };
}

function readEnergize(head: Head<EnergizeEvent['type']>, fields: LogFields): EnergizeEvent {
  return {
    ...head,
    kind: 'energize',
    ...readSpellUse(fields),
    state: readState(fields),
    amount: fields.number(),
    overenergize: fields.number(),
    powerType: fields.number(),
    maxPower: fields.number(),
  };
}

function readDrain(head: Head<DrainEvent['type']>, fields: LogFields): DrainEvent {
  return {
    ...head,
    kind: 'drain',
    ...readSpellUse(fields),
    state: readState(fields),
    amount: fields.number(),
    powerType: fields.number(),
    gained: fields.number(),
    maxPower: fields.number(),
  };
}

function readAura(head: Head<AuraEvent['type']>, fields: LogFields): AuraEvent {
  return {
    ...head,
    kind: 'aura',
    ...readSpellUse(fields),
    auraType: fields.oneOf(AURA_TYPES),
    absorb: fields.isAtEnd ? undefined : fields.number(),
  };
}

function readAuraDose(head: Head<AuraEvent['type']>, fields: LogFields): AuraEvent {
  return {
    ...head,
    kind: 'aura',
    ...readSpellUse(fields),
    auraType: fields.oneOf(AURA_TYPES),
    stacks: fields.number(),
  };
}

function readEnchant(head: Head<EnchantEvent['type']>, fields: LogFields): EnchantEvent {
  return {
    ...head,
    kind: 'enchant',
    ...readUnits(fields),
    enchantName: fields.text(),
    itemId: fields.number(),
    itemName: fields.text(),
  };
}

function readDeath(fields: LogFields) {
  return { ...readUnits(fields), feigned: fields.flag() };
}

function readCombatantInfo(
  head: Head<CombatantInfoEvent['type']>,
  fields: LogFields,
): CombatantInfoEvent {
  const event: CombatantInfoEvent = {
    ...head,
    kind: 'combatantInfo',
    playerGuid: fields.next(),
    // The faction and the statistics.
    specializationId: fields.skip(23).number(),
    talents: readTalents(fields.list()),
    // A group that only has zeros.
    gear: readGear(fields.skip(1).list()),
    auras: readAuras(fields.list()),
  };
  // Not known.
  fields.skip(4);
  return event;
}

function readTalents(fields: LogFields): Talent[] {
  const talents: Talent[] = [];
  while (!fields.isAtEnd) {
    const talent = fields.group();
    talents.push({
      nodeId: talent.number(),
      // Leaves out the ID of what the player learned, because the node already tells which talent it is.
      rank: talent.skip(1).number(),
    });
  }
  return talents;
}

function readGear(fields: LogFields): CombatantInfoEvent['gear'] {
  const gear: CombatantInfoEvent['gear'] = [];
  while (!fields.isAtEnd) {
    const item = fields.group();
    const [itemId, itemLevel] = [item.number(), item.number()];
    // Two more groups follow: its bonuses, which hardly any item has, and its gems, which none has.
    const enchants = readEnchants(item.group());
    gear.push(itemId === 0 ? undefined : { itemId, itemLevel, ...enchants });
  }
  return gear;
}

/** The group is empty for an item without any enchantment. */
function readEnchants(fields: LogFields): Pick<GearItem, 'enchantId' | 'temporaryEnchantId'> {
  if (fields.isAtEnd) {
    return {};
  }
  return {
    enchantId: fields.number() || undefined,
    temporaryEnchantId: fields.number() || undefined,
  };
}

function readAuras(fields: LogFields): CombatantInfoEvent['auras'] {
  const auras: CombatantInfoEvent['auras'] = [];
  while (!fields.isAtEnd) {
    auras.push({ casterGuid: fields.next(), spellId: fields.number() });
    // Always 1.
    fields.skip(1);
  }
  return auras;
}
