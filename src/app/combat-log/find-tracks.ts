import type { Fight } from './fight';
import { findHealthBefore } from './find-deaths';
import { timeInFight } from './hit';
import type { LogEvent, UnitState } from './log-event';
import type { Life, Resource, ResourceKind, Sample, Track } from './track';
import { creatureId, isControlledByPlayer, isCreature, isFriendly, namedUnits } from './unit';

/** Creatures with this level only run around, such as spiders and frogs. */
const CRITTER_LEVEL = 1;

/** In milliseconds. A boss that the log shows this soon was already there at the pull. */
const MAX_LATE = 10_000;

/** In milliseconds. The raid can ignore an add for a while, but it hardly does so until the end. */
const MIN_GONE = 20_000;

/**
 * The resources that a unit has all the time, by the type in the log. The others are combo points, and the
 * health that Life Tap costs.
 */
const RESOURCES: ReadonlyMap<number, ResourceKind> = new Map([
  [0, 'mana'],
  [1, 'rage'],
  [2, 'focus'],
  [3, 'energy'],
]);

type StateEvent = Extract<LogEvent, { state: UnitState }>;

/** All the creatures with the same `creatureId`. */
interface Kind {
  name: string;
  isFriend: boolean;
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

  /** Ends the lives of the adds that disappeared. */
  finish(): Track[] {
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
    const life = track && this.findLife(track, state, time);
    if (!life) {
      return;
    }
    const { x, y, facing, health, maxHealth } = state;
    const resource = findResource(state, life.samples.at(-1));
    const sample = { time, x, y, facing, health, maxHealth, resource };
    if (life.samples.length === 0) {
      life.samples.push({ ...sample, time: life.start, health: findHealthBefore(event, state) });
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

  /** Gives the life that a unit has now. A dead player who has some health again is back. */
  private findLife({ role, lives }: Track, { health }: UnitState, time: number): Life | undefined {
    const last = lives.at(-1);
    if (last && !last.hasDied) {
      return last;
    }
    if (health === 0 || (last && role !== 'player')) {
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
