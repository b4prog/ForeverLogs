import { assertNever } from '../shared/assert-never';
import type { AuraEvent, LogEvent, WorldMarkerPlacedEvent } from './log-event';
import { isPlayer, namedUnits } from './unit';

/**
 * Mind Control and Subjugate Demon. Whoever casts one of them controls the target, which the log does
 * not say anywhere else.
 */
const CONTROL_SPELLS: ReadonlySet<number> = new Set([605, 10911, 10912, 1098, 11725, 11726]);

/** Remembers what the log said about things that can last from one fight to the next. */
export class LogHistory {
  private readonly playerNames = new Map<string, string>();
  private readonly owners = new Map<string, string>();
  private readonly auras = new Map<string, AuraEvent>();
  private readonly markers = new Map<number, WorldMarkerPlacedEvent>();

  /** The auras that are active now. Each is the last event about it, with its number of stacks. */
  get activeAuras(): AuraEvent[] {
    return [...this.auras.values()];
  }

  /** The raid markers that are on the ground now. */
  get placedMarkers(): WorldMarkerPlacedEvent[] {
    return [...this.markers.values()];
  }

  playerName(guid: string): string | undefined {
    return this.playerNames.get(guid);
  }

  /** The unit that controls this one, or that did last. */
  owner(guid: string): string | undefined {
    return this.owners.get(guid);
  }

  add(event: LogEvent): void {
    this.addNames(event);
    this.addOwners(event);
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
 * Tells which events are about the same aura. The same spell from two players makes two auras.
 *
 * From two creatures it only makes one. The log can name another creature when the aura ends than when
 * it started, as it does for Warchief's Blessing.
 */
function auraKey({ source, target, spell }: AuraEvent): string {
  const caster = source && isPlayer(source.guid) ? source.guid : '';
  return [target.guid, spell.id, caster].join(' ');
}
