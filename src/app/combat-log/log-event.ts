/** A player, a pet, a creature or an object. */
export interface Unit {
  /**
   * Identifies the unit. It starts with `Player`, `Pet`, `Creature`, `Vehicle`, `GameObject` or
   * `Corpse`.
   */
  guid: string;
  /** In the language of the game, except for players: `Name-Surname-Ruleset-Region`. */
  name: string;
  /**
   * Bits that tell what the unit is, who controls it, whose side it is on and if it is in the raid.
   *
   * Once a creature is gone, they call it neutral and no longer tell that a player controlled it. This
   * can be a totem whose last bolt still flies.
   */
  flags: number;
  /** Bits that tell which target icon the unit has, such as the skull. */
  raidFlags: number;
}

export interface Spell {
  id: number;
  /** In the language of the game. Compare spells by `id`. */
  name: string;
  /** Bits: 1 physical, 2 holy, 4 fire, 8 nature, 16 frost, 32 shadow and 64 arcane. */
  school: number;
}

/**
 * A unit at the time of an event. The log has none for a creature that the game does not see, such as a
 * boss in the fog, even when somebody hits it there.
 */
export interface UnitState {
  /** The unit that this describes. */
  guid: string;
  /** The unit that controls it, for a pet or a guardian. */
  ownerGuid?: string;
  /**
   * What the unit has after the event, such as after a hit or after a heal.
   *
   * Some changes have no event. Health comes back by itself, and neither the cost of Life Tap nor the
   * damage of Coiled Gallows is in the log. A deadly fall does not seem to be there either.
   */
  health: number;
  /**
   * When it changes, the health changes with it. An event at that moment can already have the new health,
   * but still the old maximum, such as when a druid stops being a bear.
   */
  maxHealth: number;
  /** What its shields can still absorb. */
  absorb: number;
  /**
   * The kind of its resource, as in `EnergizeEvent`. If the unit has several, such as energy and combo
   * points, this is the first one. A cast that costs something else has that instead: combo points, or
   * health with -2.
   */
  powerType: number;
  /**
   * What is left of the resource. The log has it from before the cost of a cast, but this is without that
   * cost. The log counts rage in tenths, also in the maximum.
   */
  power: number;
  /**
   * What is already missing from `power` because the event is a cast that costs it. The log does not know the
   * talents that make a spell cheaper, so the unit can have more left than `power`.
   */
  powerCost: number;
  /** This is 0 for a unit without a resource, such as most creatures. */
  maxPower: number;
  /** How many combo points a cast used. Missing if it used none. */
  comboPoints?: number;
  /** In yards. It grows to the north. */
  x: number;
  /** In yards. It grows to the west. */
  y: number;
  /** Where it looks, in radians. This is 0 for the north, and grows to the west. */
  facing: number;
  /**
   * The level of a creature. The boss of a raid has 63, and so do some invisible creatures that only
   * cast its spells. For a player, this is the average level of the equipped items instead.
   */
  level: number;
}

/** Where a unit is, and where it looks. */
export type Place = Pick<UnitState, 'x' | 'y' | 'facing'>;

export type AuraType = 'BUFF' | 'DEBUFF';

export type Environment = 'Drowning' | 'Falling' | 'Fatigue' | 'Fire' | 'Lava' | 'Slime';

export type MissType =
  | 'ABSORB'
  | 'BLOCK'
  | 'DEFLECT'
  | 'DODGE'
  | 'EVADE'
  | 'IMMUNE'
  | 'MISS'
  | 'PARRY'
  | 'REFLECT'
  | 'RESIST';

interface TimedEvent {
  /** In milliseconds since 1970, as in a `Date`. */
  time: number;
}

interface UnitEvent extends TimedEvent {
  /** Missing when the log does not tell who did it. */
  source?: Unit;
  target: Unit;
}

interface SpellEvent extends UnitEvent {
  spell: Spell;
}

interface Damage extends UnitEvent {
  /** Missing for a melee hit and for damage from the environment. */
  spell?: Spell;
  /** What the target took: with the overkill, without what was resisted, blocked or absorbed. */
  amount: number;
  /** What the hit was worth before armor, critical damage and any other change. */
  baseAmount: number;
  /** The part of `amount` that exceeded the health of the target. A hit on somebody who is already dead has none. */
  overkill: number;
  /** Bits, as in `Spell`. */
  school: number;
  resisted: number;
  blocked: number;
  /**
   * What shields absorbed. There is an `AbsorbEvent` for each of them, and together they have the same
   * amount.
   *
   * It also has the damage that Blessing of Sacrifice moved to a paladin. That has no such event, but a
   * `DAMAGE_SPLIT` on the paladin.
   */
  absorbed: number;
  critical: boolean;
  glancing: boolean;
  crushing: boolean;
}

export interface DamageEvent extends Damage {
  kind: 'damage';
  type:
    | 'SPELL_DAMAGE'
    | 'SPELL_PERIODIC_DAMAGE'
    | 'RANGE_DAMAGE'
    | 'SWING_DAMAGE'
    | 'DAMAGE_SHIELD'
    | 'DAMAGE_SPLIT'
    | 'ENVIRONMENTAL_DAMAGE';
  /** The target. Only a `SWING_DAMAGE` gives the source instead. */
  state: UnitState;
  /** Only for `ENVIRONMENTAL_DAMAGE`. */
  environment?: Environment;
  /**
   * Whether the game calls the spell an area effect, such as Consecration. Some other spells hit
   * several targets too, such as Cleave.
   */
  area?: boolean;
}

/**
 * What a melee hit did to the target.
 *
 * The log has such a hit twice, so counting both would double the damage. The other event is a
 * `SWING_DAMAGE`, or a `SWING_MISSED` if shields absorbed the whole hit.
 *
 * The other event is about the source, and this one is about the target. Each is missing while the game
 * does not see that unit, such as a boss in the fog. It always sees the raid. So count the other event
 * for what the raid does, and this one for what the raid takes.
 *
 * Both have the same sum of `amount` and `absorbed`. If another hit came in between and used up a
 * shield, only this event has the right part of each.
 */
export interface DamageLandedEvent extends Damage {
  kind: 'damageLanded';
  type: 'SWING_DAMAGE_LANDED';
  /** The target. */
  state: UnitState;
}

export interface HealEvent extends SpellEvent {
  kind: 'heal';
  type: 'SPELL_HEAL' | 'SPELL_PERIODIC_HEAL';
  /** The target. */
  state: UnitState;
  /** What the spell healed, with the overhealing. */
  amount: number;
  /** The part of `amount` that the target did not need. */
  overhealing: number;
  absorbed: number;
  critical: boolean;
}

/** A shield protected the target from an attack of the source. */
export interface AbsorbEvent extends UnitEvent {
  kind: 'absorb';
  type: 'SPELL_ABSORBED';
  /** The spell of the attack. Missing for a melee hit. */
  spell?: Spell;
  /** The unit that gave the shield to the target. */
  shieldSource?: Unit;
  shield: Spell;
  /** The damage that the shield absorbed. */
  amount: number;
  /** What the attack was worth before armor, critical damage and any other change. */
  baseAmount: number;
  critical: boolean;
}

/** An attack of the source did no damage to the target. */
export interface MissEvent extends UnitEvent {
  kind: 'miss';
  type:
    | 'SPELL_MISSED'
    | 'SPELL_PERIODIC_MISSED'
    | 'RANGE_MISSED'
    | 'SWING_MISSED'
    | 'DAMAGE_SHIELD_MISSED';
  /** Missing for a melee attack. */
  spell?: Spell;
  missType: MissType;
  /** The damage that was absorbed, blocked or resisted. It is 0 for the other types. */
  amount: number;
  /** Only for `ABSORB`. */
  critical?: boolean;
  /** As in `DamageEvent`. */
  area?: boolean;
}

/** The target got mana, rage, energy or another power. */
export interface EnergizeEvent extends SpellEvent {
  kind: 'energize';
  type: 'SPELL_ENERGIZE' | 'SPELL_PERIODIC_ENERGIZE';
  /** The target. */
  state: UnitState;
  /** What the target gained. Negative when its combo points start over on another enemy. */
  amount: number;
  /**
   * What came on top of `amount` and was lost, because the target reached its maximum. What comes again and
   * again, such as from a totem, has no event at all while there is no room for it.
   */
  overenergize: number;
  /** 0 mana, 1 rage, 2 focus, 3 energy, 4 combo points. There are others. */
  powerType: number;
  maxPower: number;
}

/** The target lost mana, rage, energy or another power. */
export interface DrainEvent extends SpellEvent {
  kind: 'drain';
  type: 'SPELL_DRAIN' | 'SPELL_LEECH';
  /** The target. */
  state: UnitState;
  /** What the target lost. */
  amount: number;
  /** As in `EnergizeEvent`. */
  powerType: number;
  /**
   * What the source got for it, which can be more than `amount`. There is no `EnergizeEvent` for it. This is
   * always 0 for `SPELL_DRAIN`.
   */
  gained: number;
  /** Of the target. */
  maxPower: number;
}

/**
 * The source started to cast a spell. The log never tells on whom.
 *
 * A `CastEvent` of the same spell follows if the source finishes it. If not, the log does not tell when or
 * why it stopped, except for an interrupt and for the player who recorded the log. A unit has to stop one
 * cast before it starts another, but a hunter goes on with Auto Shot during all other casts.
 */
export interface CastStartEvent extends TimedEvent {
  kind: 'castStart';
  type: 'SPELL_CAST_START';
  source?: Unit;
  spell: Spell;
}

/**
 * The source cast a spell. A channel has this at its start. Nothing tells when it ends, but the aura that it
 * gives somebody ends at the same time.
 *
 * Arcane Missiles and Penance are different. Each of their bolts has this event, up to a second after the
 * last one, and the channel itself has none.
 */
export interface CastEvent extends TimedEvent {
  kind: 'cast';
  type: 'SPELL_CAST_SUCCESS';
  /** Missing when the log does not tell who did it. */
  source?: Unit;
  /** Missing for a spell without a target, and for one that hits an area, such as Cone of Cold. */
  target?: Unit;
  spell: Spell;
  /** The source, even when `source` is missing. */
  state: UnitState;
}

/**
 * A spell could not be cast, or its cast was stopped. The log only has this for the player who recorded it.
 */
export interface CastFailedEvent extends TimedEvent {
  kind: 'castFailed';
  type: 'SPELL_CAST_FAILED';
  source?: Unit;
  spell: Spell;
  /** In the language of the game. */
  reason: string;
}

/**
 * A buff or a debuff of the target changed. The source is the unit that cast it.
 *
 * A player can have the same aura twice at once, such as from the enchantments of two weapons. When a
 * player dies, this tells which auras end. These events are up to 20 ms before the hit that killed the player,
 * and none comes after the death. In contrast, what a hit uses up, such as a shield or a charge, ends after that
 * hit.
 *
 * The log has no such event about a creature while the game does not see it, such as a boss in the fog.
 * When the creature comes back, all the auras that it has then start again.
 */
export interface AuraEvent extends SpellEvent {
  kind: 'aura';
  type:
    | 'SPELL_AURA_APPLIED'
    | 'SPELL_AURA_APPLIED_DOSE'
    | 'SPELL_AURA_REFRESH'
    | 'SPELL_AURA_REMOVED_DOSE'
    | 'SPELL_AURA_REMOVED';
  auraType: AuraType;
  /**
   * How many times the aura is now stacked. Only for the two `DOSE` types. An aura can start with several
   * stacks, such as the charges of a shield, and only its first change shows that.
   */
  stacks?: number;
  /** What the aura can still absorb, even when it ends. Only for shields. */
  absorb?: number;
}

/** An attack of the source ended an aura of the target. A `SPELL_AURA_REMOVED` follows. */
export interface AuraBrokenEvent extends UnitEvent {
  kind: 'auraBroken';
  type: 'SPELL_AURA_BROKEN' | 'SPELL_AURA_BROKEN_SPELL';
  /** The aura. */
  spell: Spell;
  /** The spell of the attack. Missing for a melee hit. */
  breakingSpell?: Spell;
  auraType: AuraType;
}

/**
 * The source removed an aura from the target, or one of its stacks.
 *
 * The aura also has its own `SPELL_AURA_REMOVED` or `SPELL_AURA_REMOVED_DOSE`.
 */
export interface DispelEvent extends SpellEvent {
  kind: 'dispel';
  type: 'SPELL_DISPEL';
  removedAura: Spell;
  auraType: AuraType;
}

/** The source could not remove an aura from the target, which keeps it. */
export interface DispelFailedEvent extends SpellEvent {
  kind: 'dispelFailed';
  type: 'SPELL_DISPEL_FAILED';
  aura: Spell;
}

export interface InterruptEvent extends SpellEvent {
  kind: 'interrupt';
  type: 'SPELL_INTERRUPT';
  /** What the target was casting. */
  interruptedSpell: Spell;
}

/** The source called the target, which is a pet, a guardian or a totem. */
export interface SummonEvent extends SpellEvent {
  kind: 'summon';
  type: 'SPELL_SUMMON';
}

/** The source placed the target, which is an object such as a trap. */
export interface CreateEvent extends SpellEvent {
  kind: 'create';
  type: 'SPELL_CREATE';
}

/**
 * The source offered the dead target to come back to life. No event tells whether the target accepted, only its health in
 * a later one. A Soulstone and the Reincarnation of a shaman have no such event.
 */
export interface ResurrectEvent extends SpellEvent {
  kind: 'resurrect';
  type: 'SPELL_RESURRECT';
}

export interface ExtraAttacksEvent extends SpellEvent {
  kind: 'extraAttacks';
  type: 'SPELL_EXTRA_ATTACKS';
  count: number;
}

/** An item of the target got a temporary enchantment, such as an oil, or lost it. */
export interface EnchantEvent extends UnitEvent {
  kind: 'enchant';
  type: 'ENCHANT_APPLIED' | 'ENCHANT_REMOVED';
  /** In the language of the game. */
  enchantName: string;
  itemId: number;
  /** In the language of the game. */
  itemName: string;
}

interface Death {
  /**
   * Whether the target only looks dead, as a hunter does with Feign Death. This is all that the log has about that
   * ability, neither a cast nor an aura. Some enemies do so too, long before they die.
   */
  feigned: boolean;
}

/**
 * The target died. A priest with Spirit of Redemption can go on healing as a spirit, and gets another one when the
 * spirit ends, about 15 seconds later. Until then, the spirit has all its health and mana in the log.
 */
export interface DeathEvent extends UnitEvent, Death {
  kind: 'death';
  type: 'UNIT_DIED' | 'UNIT_DESTROYED';
}

/** The source struck the killing blow. Most targets also get a `UNIT_DIED`, but not all of them. */
export interface KillEvent extends UnitEvent, Death {
  kind: 'kill';
  type: 'PARTY_KILL';
}

/** A spell killed the target, whatever its health was. */
export interface InstakillEvent extends SpellEvent, Death {
  kind: 'instakill';
  type: 'SPELL_INSTAKILL';
}

/** A talent of a player, in one of the three trees of the class. */
export interface Talent {
  /** Its place in the trees. */
  nodeId: number;
  /** How many points the player has in it. */
  rank: number;
}

/** What a player wears in a slot. */
export interface GearItem {
  itemId: number;
  itemLevel: number;
  /** The ID of the enchantment that stays on the item. Missing if it has none. */
  enchantId?: number;
  /** The ID of one that ends after a while, such as an oil or a poison. Missing if it has none. */
  temporaryEnchantId?: number;
}

/** A player at the start of an encounter. There is none for a player who only comes after the pull. */
export interface CombatantInfoEvent extends TimedEvent {
  kind: 'combatantInfo';
  type: 'COMBATANT_INFO';
  playerGuid: string;
  /** Tells the class of the player: this game has a single specialization for each class. */
  specializationId: number;
  /** Only those with a point in them. */
  talents: Talent[];
  /**
   * By slot: the head, the neck, the shoulders, the shirt, the chest, the waist, the legs, the feet, the wrists,
   * the hands, two fingers, two trinkets, the back, both hands, what is ranged or a relic, and the tabard. There is
   * nothing for an empty slot.
   */
  gear: (GearItem | undefined)[];
  /**
   * Some of the auras that the player already had. Many are missing, even among the raid buffs. The spell
   * 1243969 is there for each player with the buff Well Fed, next to that buff, and no other event ever tells about
   * these two. Some elixirs are always there, such as Elixir of the Mongoose, and others never, such as Greater
   * Mageblood Elixir.
   */
  auras: { casterGuid: string; spellId: number }[];
}

export interface Encounter {
  encounterId: number;
  /** In the language of the game. */
  name: string;
  difficultyId: number;
  groupSize: number;
}

export interface EncounterStartEvent extends TimedEvent, Encounter {
  kind: 'encounterStart';
  type: 'ENCOUNTER_START';
  instanceId: number;
}

export interface EncounterEndEvent extends TimedEvent, Encounter {
  kind: 'encounterEnd';
  type: 'ENCOUNTER_END';
  /** Whether the raid won. */
  kill: boolean;
  /** In milliseconds. */
  duration: number;
}

/** The player who recorded the log entered another zone. A raid can have several. */
export interface ZoneChangeEvent extends TimedEvent {
  kind: 'zoneChange';
  type: 'ZONE_CHANGE';
  /** The raid, or the continent outside of one. */
  instanceId: number;
  /** The zone, which is not always the raid. In the language of the game. */
  name: string;
  /** 0 outside of a raid. */
  difficultyId: number;
}

/** The player who recorded the log moved to another map. This never happens inside a raid. */
export interface MapChangeEvent extends TimedEvent {
  kind: 'mapChange';
  type: 'MAP_CHANGE';
  mapId: number;
  /** In the language of the game. */
  name: string;
  /** The borders of the map. `north` and `south` compare to `x`, `west` and `east` to `y`. */
  north: number;
  south: number;
  west: number;
  east: number;
}

/** A player placed a raid marker on the ground. */
export interface WorldMarkerPlacedEvent extends TimedEvent {
  kind: 'worldMarkerPlaced';
  type: 'WORLD_MARKER_PLACED';
  instanceId: number;
  /** From 0 to 7: the square, the triangle, the diamond, the cross, the star, the circle, the moon, the skull. */
  marker: number;
  /** As in `UnitState`. */
  x: number;
  /** As in `UnitState`. */
  y: number;
}

export interface WorldMarkerRemovedEvent extends TimedEvent {
  kind: 'worldMarkerRemoved';
  type: 'WORLD_MARKER_REMOVED';
  /** As in `WorldMarkerPlacedEvent`. */
  marker: number;
}

/**
 * The start of a recording. A log has several of them if the player started to record again.
 *
 * The game can write it before the last events of the previous recording, which are up to a few minutes
 * older. So its time tells which events the recording has, not its place. All other events are in order.
 */
export interface HeaderEvent extends TimedEvent {
  kind: 'header';
  type: 'COMBAT_LOG_VERSION';
  /** The version of the format. */
  version: number;
  /**
   * Whether Advanced Combat Logging was on. Without it, the log does not have any `UnitState`, and
   * most of its lines cannot be read.
   */
  advanced: boolean;
  gameVersion: string;
  /** Tells which World of Warcraft wrote the log. Forever has 18. */
  projectId: number;
}

/**
 * What the game wrote on a line of the log.
 *
 * `type` is the name that the log gives to the event. The types that mean the same to the analysis
 * share a `kind`.
 */
export type LogEvent =
  | DamageEvent
  | DamageLandedEvent
  | HealEvent
  | AbsorbEvent
  | MissEvent
  | EnergizeEvent
  | DrainEvent
  | CastStartEvent
  | CastEvent
  | CastFailedEvent
  | AuraEvent
  | AuraBrokenEvent
  | DispelEvent
  | DispelFailedEvent
  | InterruptEvent
  | SummonEvent
  | CreateEvent
  | ResurrectEvent
  | ExtraAttacksEvent
  | EnchantEvent
  | DeathEvent
  | KillEvent
  | InstakillEvent
  | CombatantInfoEvent
  | EncounterStartEvent
  | EncounterEndEvent
  | ZoneChangeEvent
  | MapChangeEvent
  | WorldMarkerPlacedEvent
  | WorldMarkerRemovedEvent
  | HeaderEvent;

export type EventType = LogEvent['type'];

/** An event that tells what a unit was like after it. */
export type StateEvent = Extract<LogEvent, { state: UnitState }>;
