import type { Fight } from './fight';
import { timeInFight } from './hit';
import type { LogEvent, UnitState } from './log-event';
import type { Life, Track } from './track';
import { creatureId, isControlledByPlayer, isCreature, isFriendly } from './unit';

/** Creatures with this level only run around, such as spiders and frogs. */
const CRITTER_LEVEL = 1;

/** In milliseconds. A boss that the log shows this soon was already there at the pull. */
const MAX_LATE = 10_000;

/** In milliseconds. The raid can ignore an add for a while, but it hardly does so until the end. */
const MIN_GONE = 20_000;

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
    if ('state' in event) {
      this.addState(event.state, time);
    } else if (event.kind === 'death' && !event.feigned) {
      this.endLife(event.target.guid, time);
    }
  }

  /** Ends the lives of the adds that disappeared. */
  finish(): Track[] {
    const tracks = [...this.tracks.values()];
    const adds = tracks.filter(({ role }) => role === 'add');
    for (const life of adds.flatMap(({ lives }) => lives)) {
      const lastTime = life.samples.at(-1)?.time ?? life.start;
      if (!life.hasDied && this.duration - lastTime >= MIN_GONE) {
        life.end = lastTime;
      }
    }
    return tracks;
  }

  private addState(state: UnitState, time: number): void {
    const track = this.tracks.get(state.guid) ?? this.addCreature(state);
    const life = track && this.findLife(track, state, time);
    if (!life) {
      return;
    }
    const { x, y, facing, health, maxHealth } = state;
    if (life.samples.at(-1)?.time === time) {
      life.samples.pop();
    }
    life.samples.push({ time, x, y, facing, health, maxHealth });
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
