import { assertNever } from '../shared/assert-never';
import type { Fight, PlayerClass } from './fight';
import type { AuraEvent, LogEvent, WorldMarkerPlacedEvent } from './log-event';
import { isPlayer, namedUnits } from './unit';

/** The class of each specialization. There is no 1483 in any known log. */
const CLASSES: ReadonlyMap<number, PlayerClass> = new Map([
  [1482, 'Mage'],
  [1484, 'Druid'],
  [1485, 'Hunter'],
  [1486, 'Paladin'],
  [1487, 'Priest'],
  [1488, 'Rogue'],
  [1489, 'Shaman'],
  [1490, 'Warlock'],
  [1491, 'Warrior'],
]);

/**
 * Mind Control and Subjugate Demon. Whoever casts one of them controls the target, which the log does
 * not say anywhere else.
 */
const CONTROL_SPELLS: ReadonlySet<number> = new Set([605, 10911, 10912, 1098, 11725, 11726]);

/** What a fight knows from before the pull, which its own lines do not tell. */
export type FightContext = Pick<
  Fight,
  'instanceId' | 'instanceName' | 'players' | 'owners' | 'auras' | 'markers'
>;

const NO_CONTEXT: FightContext = {
  instanceId: 0,
  players: [],
  owners: new Map(),
  auras: [],
  markers: [],
};

/** Remembers what the log said about things that can last from one fight to the next. */
export class LogHistory {
  private instanceNames: Map<number, string | undefined>;
  private playerNames: Map<string, string | undefined>;
  private playerClasses: Map<string, PlayerClass | undefined>;
  private owners: Map<string, string>;
  private auras: Map<string, AuraEvent>;
  private markers: Map<number, WorldMarkerPlacedEvent>;
  private zoneName?: string;

  /** Starts with nothing, as a log does, or with the context of a single fight. */
  constructor(context = NO_CONTEXT) {
    this.instanceNames = new Map([[context.instanceId, context.instanceName]]);
    this.playerNames = new Map(context.players.map(({ guid, name }) => [guid, name]));
    this.playerClasses = new Map(
      context.players.map(({ guid, playerClass }) => [guid, playerClass]),
    );
    this.owners = new Map(context.owners);
    this.auras = new Map(context.auras.map((aura) => [auraKey(aura), aura]));
    this.markers = new Map(context.markers.map((marker) => [marker.marker, marker]));
  }

  /** Gives a history that remembers the same, and that does not change with this one. */
  copy(): LogHistory {
    const copy = new LogHistory();
    copy.instanceNames = new Map(this.instanceNames);
    copy.playerNames = new Map(this.playerNames);
    copy.playerClasses = new Map(this.playerClasses);
    copy.owners = new Map(this.owners);
    copy.auras = new Map(this.auras);
    copy.markers = new Map(this.markers);
    copy.zoneName = this.zoneName;
    return copy;
  }

  /** The auras that are active now. Each is the last event about it, with its number of stacks. */
  get activeAuras(): AuraEvent[] {
    return [...this.auras.values()];
  }

  /** The raid markers that are on the ground now. */
  get placedMarkers(): WorldMarkerPlacedEvent[] {
    return [...this.markers.values()];
  }

  /**
   * The name of a raid. This is the first zone that the log names in it, because the next ones can be
   * parts of the raid. The log only names a zone when that name changes. So if it has not named any by
   * the first fight, the raid has the same name as the zone at its entrance.
   */
  instanceName(instanceId: number): string | undefined {
    return this.instanceNames.get(instanceId);
  }

  playerName(guid: string): string | undefined {
    return this.playerNames.get(guid);
  }

  /**
   * The log only tells the class of who is there at a pull. For somebody who comes later, this is from an earlier one,
   * because a player never changes the class.
   */
  playerClass(guid: string): PlayerClass | undefined {
    return this.playerClasses.get(guid);
  }

  /** The unit that controls this one, or that did last. */
  owner(guid: string): string | undefined {
    return this.owners.get(guid);
  }

  add(event: LogEvent): void {
    this.addNames(event);
    this.addOwners(event);
    if (event.kind === 'zoneChange') {
      this.zoneName = event.name;
    }
    if (event.kind === 'zoneChange' || event.kind === 'encounterStart') {
      this.nameInstance(event.instanceId);
    }
    if (event.kind === 'combatantInfo') {
      this.playerClasses.set(event.playerGuid, CLASSES.get(event.specializationId));
    }
    if (event.kind === 'aura') {
      this.addAura(event);
    }
    if (event.kind === 'worldMarkerPlaced') {
      this.markers.set(event.marker, event);
    }
    if (event.kind === 'worldMarkerRemoved') {
      this.markers.delete(event.marker);
    }
  }

  /** Names the instance after the zone where the player is, unless it already has a name. */
  private nameInstance(instanceId: number): void {
    this.instanceNames.set(instanceId, this.instanceNames.get(instanceId) ?? this.zoneName);
  }

  private addNames(event: LogEvent): void {
    for (const { guid, name } of namedUnits(event)) {
      if (isPlayer(guid)) {
        this.playerNames.set(guid, name);
      }
    }
  }

  private addOwners(event: LogEvent): void {
    if ('state' in event) {
      this.addOwner(event.state.guid, event.state.ownerGuid);
    }
    if (event.kind === 'summon' || event.kind === 'create') {
      this.addOwner(event.target.guid, event.source?.guid);
    }
    if (event.kind === 'aura' && CONTROL_SPELLS.has(event.spell.id)) {
      this.addOwner(event.target.guid, event.source?.guid);
    }
  }

  private addOwner(guid: string, ownerGuid?: string): void {
    // What a player does stays with that player, even under the control of another one.
    if (ownerGuid !== undefined && !isPlayer(guid)) {
      this.owners.set(guid, ownerGuid);
    }
  }

  private addAura(event: AuraEvent): void {
    const key = auraKey(event);
    switch (event.type) {
      case 'SPELL_AURA_APPLIED':
      case 'SPELL_AURA_APPLIED_DOSE':
      case 'SPELL_AURA_REMOVED_DOSE':
        this.auras.set(key, event);
        break;
      case 'SPELL_AURA_REFRESH':
        // A refresh does not change the number of stacks, which the log leaves out.
        this.auras.set(key, { ...event, stacks: this.auras.get(key)?.stacks });
        break;
      case 'SPELL_AURA_REMOVED':
        this.auras.delete(key);
        break;
      default:
        assertNever(event.type);
    }
  }
}

/**
 * What the log said before the pull. The owners of a fight are the last ones, so its auras have to tell who
 * controlled an enemy at the pull.
 */
export function historyAtPull(fight: Fight): LogHistory {
  const history = new LogHistory(fight);
  fight.auras.forEach((aura) => {
    history.add(aura);
  });
  return history;
}

/**
 * Tells which events are about the same aura. The same spell from two players makes two auras.
 *
 * From two creatures it only makes one. The log can name another creature when the aura ends than when
 * it started, as it does for Warchief's Blessing.
 */
export function auraKey({
  source,
  target,
  spell,
}: Pick<AuraEvent, 'source' | 'target' | 'spell'>): string {
  const caster = source && isPlayer(source.guid) ? source.guid : '';
  return [target.guid, spell.id, caster].join(' ');
}
