import type { Fight } from '../combat-log/fight';
import { type AuraSpan, findAuras } from '../combat-log/find-auras';
import { type Cast, findCasts } from '../combat-log/find-casts';
import { findChannelEnds } from '../combat-log/find-channels';
import { findDamageDone, findDamageTaken } from '../combat-log/find-damage';
import { findHealing } from '../combat-log/find-healing';
import { findTracks } from '../combat-log/find-tracks';
import { type Hit, timeInFight } from '../combat-log/hit';
import type {
  CombatantInfoEvent,
  LogEvent,
  Spell,
  StateEvent,
  Unit,
} from '../combat-log/log-event';
import type { Track } from '../combat-log/track';
import { isCreature, isFriendly, isPlayer } from '../combat-log/unit';
import { hasAvoidable } from '../mechanics/find-avoidable';
import { findJournal } from '../mechanics/find-journal';
import { findAvoidableDamage, findPlayerHits, type PlayerHit } from '../mechanics/find-player-hits';
import { findSlowSpells } from '../mechanics/find-slow-spells';
import { KNOWN_BOSSES } from '../mechanics/known-bosses';
import { summarizeWipe } from '../mechanics/summarize-wipe';
import type { Ability } from './check';
import { joinMoments, joinPeriods, type Period } from './period';

/**
 * In milliseconds. If nobody hits an enemy for longer, there is none to hit, such as while a boss is away. The next
 * hit can also be that late when the raid has to run.
 */
const MAX_PAUSE = 6000;

/** The spells that hit instead of the next swing of a weapon: Heroic Strike, Cleave, Maul and Raptor Strike. */
const NEXT_SWINGS: ReadonlySet<number> = new Set([
  ...[78, 284, 285, 1608, 11564, 11565, 11566, 11567, 25286],
  ...[845, 7369, 11608, 11609, 20569],
  ...[6807, 6808, 6809, 8972, 9745, 9880, 9881],
  ...[2973, 14260, 14261, 14262, 14263, 14264, 14265, 14266],
]);

/** What hit players who should not have been in its way. */
interface Avoidable {
  /** With what missed them or was absorbed. */
  hits: readonly PlayerHit[];
  damage: readonly Hit[];
}

/** What the site finds only once for the analysis of all players of a fight. All times are after the pull. */
export class FightRecord {
  readonly fight: Fight;
  /** In milliseconds. */
  readonly duration: number;
  /** What the players and the enemies cast, with what they did not finish. */
  readonly casts: readonly Cast[];
  /** When each channel ended: see `findChannelEnds`. */
  readonly channelEnds: ReadonlyMap<Cast, number>;
  readonly auras: readonly AuraSpan[];
  /** By GUID. */
  readonly tracks: ReadonlyMap<string, Track>;
  /** What the raid did to its enemies, with its pets. */
  readonly damage: readonly Hit[];
  readonly healing: readonly Hit[];
  /** What players could have avoided. Missing if the site does not know anything like that about the boss. */
  readonly avoidable?: Avoidable;
  /** When the raid fell apart in a wipe, or the end of the fight. A death after that hardly tells anything. */
  readonly collapse: number;
  /** What the log has about each player at the pull, by GUID. */
  readonly infos: ReadonlyMap<string, CombatantInfoEvent>;
  /** What tells the state of each player, by GUID and in the order of time. */
  readonly states: ReadonlyMap<string, readonly StateEvent[]>;
  /** When the raid could hurt an enemy. */
  readonly fighting: readonly Period[];
  /** When the raid could hurt an enemy with a melee weapon. */
  readonly fightingClose: readonly Period[];
  /** When each player swung a melee weapon at an enemy, by GUID and in milliseconds. */
  readonly swings: ReadonlyMap<string, readonly number[]>;
  /** When enemies attacked each player with a melee weapon, by GUID and in milliseconds. */
  readonly attacks: ReadonlyMap<string, readonly number[]>;
  /** By ID. */
  private readonly spells: ReadonlyMap<number, Spell>;

  constructor(fight: Fight) {
    this.fight = fight;
    this.duration = fight.endTime - fight.startTime;
    const boss = KNOWN_BOSSES.get(fight.encounterId);
    this.casts = findCasts(fight, findSlowSpells(boss));
    this.channelEnds = findChannelEnds(fight, this.casts);
    this.auras = findAuras(fight);
    this.tracks = new Map(findTracks(fight).map((track) => [track.guid, track]));
    this.damage = findDamageDone(fight);
    this.healing = findHealing(fight);
    this.avoidable = hasAvoidable(boss)
      ? {
          hits: findPlayerHits(fight, boss).filter(({ isAvoidable }) => isAvoidable),
          damage: [...findAvoidableDamage(fight, boss, findDamageTaken(fight))],
        }
      : undefined;
    // For this, it does not matter what the players died of.
    const wipe = summarizeWipe(fight, findJournal(fight, [], []));
    this.collapse = wipe?.collapse?.from ?? this.duration;
    this.infos = new Map(
      fight.events.flatMap((event) =>
        event.kind === 'combatantInfo' ? [[event.playerGuid, event] as const] : [],
      ),
    );
    this.states = groupBy(fight.events.filter(isAboutPlayer), ({ state }) => state.guid);
    this.spells = new Map(
      fight.events.flatMap((event) =>
        'spell' in event && event.spell ? [[event.spell.id, event.spell] as const] : [],
      ),
    );
    const byRaid = fight.events.filter(isAttackOfPlayer);
    const swings = byRaid.filter(isSwing);
    this.fighting = joinMoments(this.listTimes(byRaid), MAX_PAUSE);
    this.fightingClose = joinMoments(this.listTimes(swings), MAX_PAUSE);
    this.swings = this.groupTimes(swings, ({ source }) => source);
    this.attacks = this.groupTimes(fight.events.filter(isSwingAtPlayer), ({ target }) => target);
  }

  /** Finds a spell as the log has it. If it has several ranks, this is the highest one. */
  findSpell({ ids }: Ability): Spell | undefined {
    return ids.flatMap((id) => this.spells.get(id) ?? []).at(-1);
  }

  /** Finds when a player had a buff, with all of its ranks. */
  findBuff(guid: string, buff?: Ability): Period[] {
    return joinPeriods(
      this.auras.filter(
        ({ target, spell }) => target.guid === guid && buff?.ids.includes(spell.id),
      ),
    );
  }

  /** Finds when a boss had less than a part of its health, from 0 to 1. */
  findLowHealth(part: number): Period[] {
    const bosses = [...this.tracks.values()].filter(({ role }) => role === 'boss');
    const samples = bosses.flatMap(({ lives }) =>
      lives.flatMap(({ samples, end }) =>
        samples.map((sample, index) => ({ ...sample, to: samples[index + 1]?.time ?? end })),
      ),
    );
    return joinPeriods(
      samples
        .filter(({ health, maxHealth }) => health > 0 && health < part * maxHealth)
        .map(({ time, to }) => ({ from: time, to })),
    );
  }

  private listTimes(events: readonly LogEvent[]): number[] {
    return events.map((event) => timeInFight(event, this.fight));
  }

  private groupTimes(
    events: readonly Attack[],
    findUnit: (event: Attack) => Unit | undefined,
  ): Map<string, number[]> {
    const groups = groupBy(events, (event) => findUnit(event)?.guid ?? '');
    return new Map([...groups].map(([guid, group]) => [guid, this.listTimes(group)]));
  }
}

function groupBy<Item>(
  items: readonly Item[],
  findKey: (item: Item) => string,
): Map<string, Item[]> {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = findKey(item);
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }
  return groups;
}

function isAboutPlayer(event: LogEvent): event is StateEvent {
  return 'state' in event && isPlayer(event.state.guid);
}

/** Somebody hit somebody else, or tried to. */
type Attack = Extract<LogEvent, { kind: 'damage' | 'damageLanded' | 'miss' }>;

/** Leaves out what goes on without the player, such as a poison. */
function isAttackOfPlayer(event: LogEvent): event is Attack {
  if (event.kind !== 'damage' && event.kind !== 'miss') {
    return false;
  }
  const { source, target, type } = event;
  const isByPlayer = source !== undefined && isPlayer(source.guid);
  return isByPlayer && isEnemy(target) && !type.includes('PERIODIC') && !type.includes('SHIELD');
}

function isEnemy(unit: Unit): boolean {
  return isCreature(unit.guid) && !isFriendly(unit);
}

function isSwing({ type, spell }: Attack): boolean {
  return type.startsWith('SWING') || (spell !== undefined && NEXT_SWINGS.has(spell.id));
}

/** The log has a melee hit twice, and always has this event for one on the raid: see `DamageLandedEvent`. */
function isSwingAtPlayer(event: LogEvent): event is Attack {
  return (
    (event.type === 'SWING_DAMAGE_LANDED' || event.type === 'SWING_MISSED') &&
    isPlayer(event.target.guid) &&
    event.source !== undefined &&
    isEnemy(event.source)
  );
}
