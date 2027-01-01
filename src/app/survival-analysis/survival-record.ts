import type { Fight } from '../combat-log/fight';
import type { AuraSpan } from '../combat-log/find-auras';
import { type Death, findDeaths } from '../combat-log/find-deaths';
import type { LogEvent, MissType } from '../combat-log/log-event';
import { isPlayer } from '../combat-log/unit';
import { DEFENSE_INDEX, type DefenseIndex } from '../defenses/defenses';
import { findOccurrences, type Occurrence } from '../mechanics/find-occurrences';
import { KNOWN_BOSSES } from '../mechanics/known-bosses';
import type { KnownBoss } from '../mechanics/mechanic';
import { FightRecord } from '../player-analysis/fight-record';
import { type Period, removePeriods } from '../player-analysis/period';
import { type Cover, type CoverContext, findCovers } from './find-covers';
import {
  findLosses,
  findSamples,
  findSteps,
  type HealthLoss,
  type HealthSample,
  type HealthStep,
} from './find-health';
import { findImpacts, type Impact } from './find-impacts';
import { findEnemyInfluences, findPlayerInfluences, type Influence } from './find-influences';
import { findDeadPeriods, findLives, type PlayerLife } from './find-lives';
import { findRecoveries, type Recovery } from './find-recoveries';
import { type DefensiveCast, findDefensiveCasts, findUses, type Use } from './find-uses';
import { groupEvents, type PlayerEvent } from './player-events';

/** What happened to a player in a fight. All of its lists are in the order of the log. */
export interface PlayerSurvival {
  guid: string;
  /** What the log has about the player, also after the end of the fight. */
  events: readonly PlayerEvent[];
  /** There is always at least one. */
  lives: readonly PlayerLife[];
  /** When the player was dead. */
  dead: readonly Period[];
  /** When the player was alive. */
  alive: readonly Period[];
  deaths: readonly Death[];
  samples: readonly HealthSample[];
  steps: readonly HealthStep[];
  losses: readonly HealthLoss[];
  impacts: readonly Impact[];
  recoveries: readonly Recovery[];
  /** The auras of the player and of the enemies that attacked the player, also those that the catalog does not have. */
  influences: readonly Influence[];
  uses: readonly Use[];
  /** What was active at each of `impacts`. */
  covers: readonly Cover[];
}

/** Finds what happened to the players of a fight. It reads the fight once, and looks at each player only on demand. */
export class SurvivalRecord {
  readonly fight: Fight;
  readonly record: FightRecord;
  /** Those of all players, in the order of the fight. */
  readonly deaths: readonly Death[];
  /** What the catalog knows about a spell. */
  readonly defenses: DefenseIndex;
  private readonly events: ReadonlyMap<string, readonly PlayerEvent[]>;
  /** By the GUID of who has them. */
  private readonly auras: ReadonlyMap<string, readonly AuraSpan[]>;
  private readonly casts: readonly DefensiveCast[];
  /** What `findCovers` needs to know about the fight. */
  readonly context: CoverContext;
  /** Missing if the site does not know the boss. */
  readonly boss?: KnownBoss;
  private readonly players = new Map<string, PlayerSurvival>();
  private occurrences?: readonly Occurrence[];

  constructor(fight: Fight, defenses = DEFENSE_INDEX) {
    this.fight = fight;
    this.defenses = defenses;
    this.record = new FightRecord(fight);
    this.deaths = findDeaths(fight);
    this.events = groupEvents(fight);
    this.auras = groupAuras(this.record.auras);
    this.casts = findDefensiveCasts(fight, defenses);
    this.boss = KNOWN_BOSSES.get(fight.encounterId);
    this.context = {
      avoided: findAvoided(fight.events),
      talents: new Map([...this.record.infos].map(([guid, { talents }]) => [guid, talents])),
    };
  }

  findPlayer(guid: string): PlayerSurvival {
    const known = this.players.get(guid) ?? this.analyze(guid);
    this.players.set(guid, known);
    return known;
  }

  /** Finds each time that a mechanic of the boss happened. There are none for a boss that the site does not know. */
  findOccurrences(): readonly Occurrence[] {
    this.occurrences ??= this.boss ? findOccurrences(this.fight, this.boss) : [];
    return this.occurrences;
  }

  private analyze(guid: string): PlayerSurvival {
    const { fight, defenses } = this;
    const events = this.events.get(guid) ?? [];
    const deaths = this.deaths.filter(({ player }) => player === guid);
    const lives = findLives(fight, events, deaths);
    const dead = findDeadPeriods(lives, this.record.duration);
    const healths = lives.map((life) => ({ life, samples: findSamples(guid, life, events) }));
    const impacts = findImpacts(fight, guid, events, deaths);
    const recoveries = findRecoveries(fight, guid, events);
    const enemies = new Set(impacts.map(({ source }) => source?.guid ?? ''));
    const influences = [
      ...findPlayerInfluences(fight, guid, this.auras.get(guid) ?? [], lives, defenses),
      ...findEnemyInfluences(
        fight,
        [...enemies].flatMap((enemy) => this.auras.get(enemy) ?? []).filter(isOnEnemy),
        defenses,
      ),
    ].sort((one, other) => one.start.index - other.start.index);
    return {
      guid,
      events,
      lives,
      dead,
      alive: removePeriods([{ from: 0, to: this.record.duration }], dead),
      deaths,
      samples: healths.flatMap(({ samples }) => samples),
      steps: healths.flatMap(({ life, samples }) => findSteps(samples, life)),
      losses: healths.flatMap(({ samples }) => findLosses(samples)),
      impacts,
      recoveries,
      influences,
      uses: findUses(fight, guid, recoveries, this.casts, defenses),
      covers: findCovers(impacts, influences, this.context),
    };
  }
}

const RECORDS = new WeakMap<Fight, SurvivalRecord>();

/**
 * Gives the record of a fight, which stays for as long as the page has the fight open. So the catalog only matters for
 * the first call, and a test can have its own one before it shows the fight.
 */
export function openSurvival(fight: Fight, defenses = DEFENSE_INDEX): SurvivalRecord {
  const record = RECORDS.get(fight) ?? new SurvivalRecord(fight, defenses);
  RECORDS.set(fight, record);
  return record;
}

function isOnEnemy({ isOnEnemy: isEnemy }: AuraSpan): boolean {
  return isEnemy;
}

function groupAuras(auras: readonly AuraSpan[]): Map<string, AuraSpan[]> {
  const groups = new Map<string, AuraSpan[]>();
  for (const span of auras) {
    const group = groups.get(span.target.guid) ?? [];
    group.push(span);
    groups.set(span.target.guid, group);
  }
  return groups;
}

/** A hit that a shield in the hand blocked in part also tells that the ability can be blocked. */
function findAvoided(events: readonly LogEvent[]): Map<number, Set<MissType>> {
  const avoided = new Map<number, Set<MissType>>();
  for (const event of events) {
    const way = readAvoided(event);
    if (way && 'spell' in event && event.spell) {
      const ways = avoided.get(event.spell.id) ?? new Set();
      ways.add(way);
      avoided.set(event.spell.id, ways);
    }
  }
  return avoided;
}

function readAvoided(event: LogEvent): MissType | undefined {
  if (event.kind === 'miss' && isPlayer(event.target.guid)) {
    return event.missType;
  }
  const isBlocked = event.kind === 'damage' && event.blocked > 0 && isPlayer(event.target.guid);
  return isBlocked ? 'BLOCK' : undefined;
}
