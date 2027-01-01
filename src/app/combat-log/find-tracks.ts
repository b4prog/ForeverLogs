import { assertNever } from '../shared/assert-never';
import type { Fight } from './fight';
import { isDamageTaken, readDamage } from './find-damage';
import { findHealthBefore } from './find-deaths';
import { timeInFight } from './hit';
import type { LogEvent, StateEvent, UnitState } from './log-event';
import { type Life, type Resource, RESOURCES, type Sample, type Track } from './track';
import { creatureId, isControlledByPlayer, isCreature, isFriendly, namedUnits } from './unit';

/** Creatures with this level only run around, such as spiders and frogs. */
const CRITTER_LEVEL = 1;

/** In milliseconds. A boss that the log shows this soon was already there at the pull. */
const MAX_LATE = 10_000;

/** In milliseconds. The raid can ignore an add for a while, but it hardly does so until the end. */
const MIN_GONE = 20_000;

/** In yards per second. */
const RUN_SPEED = 7;

/** The raid was where the first players are whom the log shows. The others can already be far from there. */
const FIRST_PLAYERS = 5;

/** The part of the way to the middle of the raid. The rest of it keeps the players apart from each other. */
const MAX_WAY_BACK = 0.85;

/** All the creatures with the same `creatureId`. */
interface Kind {
  name: string;
  isFriend: boolean;
}

type Place = Pick<Sample, 'x' | 'y'>;

/** What the log tells about where a unit was at the pull. */
interface Arrival {
  /** The first sample of the unit, which has the place of the first event. */
  start: Sample;
  /** When that event comes, as in `Sample`. */
  time: number;
}

/**
 * Follows the players through a fight, and each creature of a kind that the raid fought or healed. It leaves
 * out pets, totems of the raid, and creatures that only stood around.
 */
export function findTracks(fight: Fight): Track[] {
  const finder = new TrackFinder(fight);
  fight.events.forEach((event) => {
    finder.add(event);
  });
  return finder.finish();
}

class TrackFinder {
  private readonly fight: Fight;
  private readonly duration: number;
  /** By `creatureId`. */
  private readonly kinds: ReadonlyMap<string, Kind>;
  /** By GUID. */
  private readonly tracks: Map<string, Track>;
  /** When an event last showed that a unit was there, by GUID. The log does not always have its state then. */
  private readonly lastSigns = new Map<string, number>();
  /** One for each player whom the log shows, in the order of time. */
  private readonly arrivals: Arrival[] = [];
  /** The first sample of each boss that was there at the pull. */
  private readonly bosses: Sample[] = [];

  constructor(fight: Fight) {
    this.fight = fight;
    this.duration = fight.endTime - fight.startTime;
    this.kinds = findKinds(fight);
    this.tracks = new Map(
      fight.players.map(({ guid, name }) => [
        guid,
        { guid, name, role: 'player', lives: [this.createLife(0)] },
      ]),
    );
  }

  add(event: LogEvent): void {
    const time = timeInFight(event, this.fight);
    if (isSignOfLife(event)) {
      namedUnits(event).forEach(({ guid }) => {
        this.lastSigns.set(guid, time);
      });
    }
    if ('state' in event) {
      this.addState(event, time);
    } else if (event.kind === 'death' && !event.feigned) {
      this.endLife(event.target.guid, time);
    }
  }

  /**
   * Lets the players who ran ahead come from where the raid was, and ends the lives of the adds that
   * disappeared.
   */
  finish(): Track[] {
    moveBack(this.arrivals, this.bosses);
    const tracks = [...this.tracks.values()];
    for (const { guid, lives } of tracks.filter(({ role }) => role === 'add')) {
      const life = lives.at(-1);
      const lastTime = Math.max(life?.samples.at(-1)?.time ?? 0, this.lastSigns.get(guid) ?? 0);
      if (life && !life.hasDied && this.duration - lastTime >= MIN_GONE) {
        life.end = lastTime;
      }
    }
    return tracks;
  }

  private addState(event: StateEvent, time: number): void {
    const { state } = event;
    const track = this.tracks.get(state.guid) ?? this.addCreature(state);
    const life = track && this.findLife(track, event, time);
    if (!life) {
      return;
    }
    const { x, y, facing, health, maxHealth } = state;
    const resource = findResource(state, life.samples.at(-1));
    const sample = { time, x, y, facing, health, maxHealth, resource };
    if (life.samples.length === 0) {
      const start = { ...sample, time: life.start, health: findHealthBefore(event, state) };
      life.samples.push(start);
      this.addStart(track, { start, time });
    }
    if (life.samples.at(-1)?.time === time) {
      life.samples.pop();
    }
    life.samples.push(sample);
    // The log does not tell the death of every add.
    if (track.role === 'add' && health === 0) {
      this.endLife(state.guid, time);
    }
  }

  /**
   * Leaves out a unit that joins the fight later or comes back to life, because its life starts with its first
   * event.
   */
  private addStart({ role }: Track, arrival: Arrival): void {
    if (arrival.start.time > 0) {
      return;
    }
    switch (role) {
      case 'player':
        this.arrivals.push(arrival);
        break;
      case 'boss':
        this.bosses.push(arrival.start);
        break;
      case 'add':
      case 'friend':
        break;
      default:
        assertNever(role);
    }
  }

  private addCreature({ guid, level }: UnitState): Track | undefined {
    const kind = isCreature(guid) && level > CRITTER_LEVEL && this.kinds.get(creatureId(guid));
    if (!kind) {
      return undefined;
    }
    const enemy = this.fight.bosses.some((boss) => boss.guid === guid) ? 'boss' : 'add';
    const track: Track = {
      guid,
      name: kind.name,
      role: kind.isFriend ? 'friend' : enemy,
      lives: [],
    };
    this.tracks.set(guid, track);
    return track;
  }

  /** Gives the life that a unit has now. Of the dead, only a player can come back. */
  private findLife({ role, lives }: Track, event: StateEvent, time: number): Life | undefined {
    const last = lives.at(-1);
    if (last && !last.hasDied) {
      return last;
    }
    const startsLife = last ? role === 'player' && hadHealth(event) : event.state.health > 0;
    if (!startsLife) {
      return undefined;
    }
    const wasThere = !last && role !== 'add' && time <= MAX_LATE;
    const life = this.createLife(wasThere ? 0 : time);
    lives.push(life);
    return life;
  }

  private createLife(start: number): Life {
    return { start, end: this.duration, hasDied: false, samples: [] };
  }

  private endLife(guid: string, time: number): void {
    const life = this.tracks.get(guid)?.lives.at(-1);
    if (life && !life.hasDied) {
      Object.assign(life, { end: time, hasDied: true });
    }
  }
}

/**
 * Moves the players who ran ahead back to where the raid was at the pull. Many first events come seconds later,
 * when the players are already far in the room. A player who is farther away from the boss than the raid did
 * not run ahead, and stays at the place of the first event.
 *
 * This is a guess, but a much better one than that place: for an event after 10 seconds, it is 15 yards off at
 * Onyxia instead of 57, and 11 instead of 18 at the other bosses.
 */
function moveBack(arrivals: readonly Arrival[], bosses: readonly Sample[]): void {
  const raid = findMiddle(arrivals.slice(0, FIRST_PLAYERS).map(({ start }) => start));
  const toBoss = (place: Place) => Math.min(...bosses.map((boss) => measureDistance(place, boss)));
  const ahead = arrivals.filter(({ start }) => toBoss(start) < toBoss(raid));
  for (const { start, time } of ahead) {
    const reach = (RUN_SPEED * time) / 1000;
    const part = Math.min(MAX_WAY_BACK, reach / measureDistance(start, raid));
    start.x += part * (raid.x - start.x);
    start.y += part * (raid.y - start.y);
  }
}

function findMiddle(places: readonly Place[]): Place {
  const average = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;
  return { x: average(places.map(({ x }) => x)), y: average(places.map(({ y }) => y)) };
}

function measureDistance(from: Place, to: Place): number {
  return Math.hypot(from.x - to.x, from.y - to.y);
}

/** Gives what the unit had before if the state is only about what a single cast costs. */
function findResource(
  { powerType, power, maxPower }: UnitState,
  last?: Sample,
): Resource | undefined {
  const kind = RESOURCES.get(powerType);
  if (!kind) {
    return last?.resource;
  }
  return maxPower > 0 ? { kind, part: Math.min(1, power / maxPower) } : undefined;
}

/**
 * Whether a unit still has some health after an event, or had some until then. The first thing that the log tells
 * about a player who came back to life can be the hit that kills them again.
 */
function hadHealth(event: StateEvent): boolean {
  return event.state.health > 0 || (isDamageTaken(event) && readDamage(event).overkill > 0);
}

/**
 * Whether an event shows that its units were there. The auras of a creature and its damage over time can go
 * on without it, and an `AbsorbEvent` does not tell whether it is about such damage. The auras on a creature
 * can also outlast it.
 */
function isSignOfLife({ kind, type }: LogEvent): boolean {
  return kind !== 'aura' && kind !== 'absorb' && !type.includes('PERIODIC');
}

/** Finds the creatures that the raid hurt or healed. */
function findKinds({ events }: Fight): Map<string, Kind> {
  const kinds = new Map<string, Kind>();
  for (const event of events) {
    if (event.kind !== 'damage' && event.kind !== 'heal') {
      continue;
    }
    const { source, target } = event;
    const isByRaid = source !== undefined && isControlledByPlayer(source);
    if (isByRaid && isCreature(target.guid) && !isControlledByPlayer(target)) {
      kinds.set(creatureId(target.guid), { name: target.name, isFriend: isFriendly(target) });
    }
  }
  return kinds;
}
