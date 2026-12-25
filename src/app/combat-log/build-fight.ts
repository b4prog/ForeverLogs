import type { Boss, Fight, FightResult, Player, PlayerClass } from './fight';
import type { EncounterEndEvent, EncounterStartEvent, LogEvent, UnitState } from './log-event';
import type { LogHistory } from './log-history';
import { isControlledByPlayer, isCreature, isRaidMember, namedUnits } from './unit';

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

const BOSS_LEVEL = 63;

/** A line of the log. It has no event if the site cannot read it. */
export interface LogLine {
  text: string;
  event?: LogEvent;
}

/** What the log has of a fight. */
export interface FightRecord {
  /** What the log said before the pull. */
  history: LogHistory;
  start: EncounterStartEvent;
  /** Missing if the log does not have it, or not yet. */
  end?: EncounterEndEvent;
  lines: LogLine[];
}

/** A fight, with the lines of the log that it comes from. */
export interface FoundFight {
  fight: Fight;
  lines: string[];
}

/**
 * Puts a fight together from what the log said before the pull and from its own lines. What the log says
 * later does not change it, so the site can put the same fight together from what it stores.
 *
 * Gives nothing if the log has neither the end of the fight nor a boss in it. Nothing tells then where
 * the fight stops.
 */
export function buildFight(record: FightRecord): FoundFight | undefined {
  const { history, start, end } = record;
  const bosses = findBosses(findEvents(record.lines));
  const lines = end ? record.lines : untilLastEventOf(bosses, record.lines);
  const events = findEvents(lines);
  const lastEvent = events.at(-1);
  if (!lastEvent) {
    return undefined;
  }
  const units = new Set(events.flatMap(findUnits));
  const auras = history.activeAuras.filter((aura) => units.has(aura.target.guid));
  const markers = history.placedMarkers.filter((marker) => marker.instanceId === start.instanceId);
  // The events can name a player, or tell the owner of a pet.
  events.forEach((event) => {
    history.add(event);
  });
  const fight = {
    encounterId: start.encounterId,
    name: start.name,
    difficultyId: start.difficultyId,
    groupSize: start.groupSize,
    instanceId: start.instanceId,
    instanceName: history.instanceName(start.instanceId),
    startTime: start.time,
    endTime: (end ?? lastEvent).time,
    result: findResult(end),
    players: findPlayers(events, history),
    bosses,
    // A totem may only be known as the source of one of the auras.
    owners: findOwners([...units, ...auras.flatMap(findUnits)], history),
    auras,
    markers,
    events,
  };
  return { fight, lines: lines.map((line) => line.text) };
}

function findEvents(lines: LogLine[]): LogEvent[] {
  return lines.flatMap((line) => line.event ?? []);
}

/**
 * The lines of a fight whose end is missing. The log can go on with anything after it, but no longer
 * with the bosses. In the known logs, their last event is less than 6 seconds from the end of the fight.
 */
function untilLastEventOf(bosses: Boss[], lines: LogLine[]): LogLine[] {
  const guids = new Set(bosses.map((boss) => boss.guid));
  let count = 0;
  lines.forEach(({ event }, index) => {
    if (event && findUnits(event).some((guid) => guids.has(guid))) {
      count = index + 1;
    }
  });
  return lines.slice(0, count);
}

function findResult(end?: EncounterEndEvent): FightResult {
  if (!end) {
    return 'unfinished';
  }
  return end.kill ? 'kill' : 'wipe';
}

/** The GUIDs of the units that take part in the event. */
function findUnits(event: LogEvent): string[] {
  const guids = namedUnits(event).map((unit) => unit.guid);
  if ('state' in event) {
    guids.push(event.state.guid);
  }
  if ('playerGuid' in event) {
    guids.push(event.playerGuid);
  }
  return guids;
}

/** The log lists the raid with the class of each player. Someone who is not in that list still counts. */
function findPlayers(events: LogEvent[], history: LogHistory): Player[] {
  const classes = new Map<string, PlayerClass | undefined>();
  for (const event of events) {
    if (event.kind === 'combatantInfo') {
      classes.set(event.playerGuid, CLASSES.get(event.specializationId));
    }
    for (const { guid } of namedUnits(event).filter(isRaidMember)) {
      classes.set(guid, classes.get(guid));
    }
  }
  return [...classes].map(([guid, playerClass]) => ({
    guid,
    name: history.playerName(guid),
    playerClass,
  }));
}

/** The level alone does not make a boss: the invisible creatures that help it have the same one. */
function findBosses(events: LogEvent[]): Boss[] {
  const hurtByRaid = new Map<string, string>();
  const states = new Map<string, UnitState>();
  for (const event of events) {
    if ('state' in event) {
      states.set(event.state.guid, event.state);
    }
    if (event.kind === 'damage' && event.source && isControlledByPlayer(event.source)) {
      hurtByRaid.set(event.target.guid, event.target.name);
    }
  }
  return [...hurtByRaid].flatMap(([guid, name]) => {
    const state = states.get(guid);
    if (!state || !isCreature(guid) || state.level < BOSS_LEVEL) {
      return [];
    }
    return [{ guid, name, health: state.health, maxHealth: state.maxHealth }];
  });
}

function findOwners(units: string[], history: LogHistory): Map<string, string> {
  const owners = new Map<string, string>();
  for (const guid of units) {
    const owner = history.owner(guid);
    if (owner !== undefined) {
      owners.set(guid, owner);
    }
  }
  return owners;
}
