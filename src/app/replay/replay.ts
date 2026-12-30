import { type CastMoment, type CastPhase, findCastMoment } from '../combat-log/cast-track';
import type { Fight, PlayerClass } from '../combat-log/fight';
import { findCastTracks } from '../combat-log/find-cast-tracks';
import { findDeaths } from '../combat-log/find-deaths';
import { findMarkers, type GroundMarker } from '../combat-log/find-markers';
import { findTracks } from '../combat-log/find-tracks';
import type { Unit } from '../combat-log/log-event';
import {
  findMoment,
  isDeadAt,
  type Moment,
  type ResourceKind,
  type Track,
} from '../combat-log/track';
import { isFriendly, isPlayer } from '../combat-log/unit';
import { classColor, namePlayer } from '../fight/name-player';
import { findSlowSpells } from '../mechanics/find-slow-spells';
import { KNOWN_BOSSES } from '../mechanics/known-bosses';

type Role = Track['role'];

/** A player or a creature at one time of a fight. */
export interface ReplayUnit {
  /** The GUID. */
  id: string;
  name: string;
  role: Role;
  /** Missing for a creature, and as in `Player`. */
  playerClass?: PlayerClass;
  /** As CSS has it. */
  color: string;
  isDead: boolean;
  /** Missing while the unit is not there, and for a player whose place the log never tells. */
  now?: Moment;
  /** What it casts, or what it cast a short time ago. */
  cast?: CastMoment;
  /** On whom it casts that. Missing as in `CastPhase`. */
  target?: Target;
}

/**
 * Who is the target of a cast. Only has `now` if it tells something: not for a unit that is not in the replay,
 * such as a pet, or for a unit that casts on itself.
 */
export type Target = Pick<ReplayUnit, 'name' | 'color' | 'now'>;

/** What does not change during the fight. */
type Identity = Omit<ReplayUnit, 'isDead' | 'now' | 'cast' | 'target'>;

/** As CSS has it. A player has the color of the class instead, if the site knows it. */
export const ROLE_COLORS: Readonly<Record<Role, string>> = {
  player: 'var(--text-muted)',
  boss: 'var(--loss)',
  add: 'var(--loss)',
  friend: 'var(--gain)',
};

/** Whether the visitor can choose a unit, to see what it does. */
export function isChoosable({ role }: Pick<ReplayUnit, 'role'>): boolean {
  return role === 'player' || role === 'boss';
}

/** Tells where everybody was at any time of a fight. All times are in milliseconds after the pull. */
export class Replay {
  readonly duration: number;
  /** When the players died. */
  readonly deaths: readonly number[];
  readonly markers: readonly GroundMarker[];
  /** When units come, and when players come back to life. Only then, `momentOf` can start to know one. */
  readonly arrivals: ReadonlySet<number>;
  /** The resources that anybody has at any time. */
  readonly resources: ReadonlySet<ResourceKind>;
  private readonly units: readonly { unit: Identity; track: Track; casts: CastPhase[] }[];
  /** Who can be the target of a cast, by GUID. */
  private readonly targets: ReadonlyMap<string, Target & { track?: Track }>;

  constructor(fight: Fight) {
    this.duration = fight.endTime - fight.startTime;
    this.deaths = findDeaths(fight).map(({ time }) => time);
    this.markers = findMarkers(fight);
    const classes = new Map(fight.players.map(({ guid, playerClass }) => [guid, playerClass]));
    const casts = findCastTracks(fight, findSlowSpells(KNOWN_BOSSES.get(fight.encounterId)));
    const tracks = findTracks(fight);
    this.arrivals = new Set(tracks.flatMap(({ lives }) => lives.map(({ start }) => start)));
    this.resources = findResources(tracks);
    this.units = tracks
      .map((track) => {
        const playerClass = classes.get(track.guid);
        const unit = { ...describeUnit(track, classColor(playerClass)), playerClass };
        const order = orderOf(unit, playerClass);
        return { track, unit, order, casts: casts.get(track.guid) ?? [] };
      })
      .sort((entry, other) => entry.order.localeCompare(other.order));
    this.targets = new Map([
      ...[...casts.values()].flat().flatMap(({ target }) => describeTarget(target)),
      ...this.units.map(
        ({ unit: { id, name, color }, track }): [string, Target & { track: Track }] => [
          id,
          { name, color, track },
        ],
      ),
    ]);
  }

  /** Gives everybody who is in the fight at any time. The players are in the order of their class and name. */
  unitsAt(time: number): ReplayUnit[] {
    return this.units.map(({ unit, track, casts }) => {
      const isDead = isDeadAt(track, time);
      const cast = isDead ? undefined : findCastMoment(casts, time);
      const target = this.findTarget(unit.id, time, cast);
      return { ...unit, isDead, now: findMoment(track, time), cast, target };
    });
  }

  /** Tells where a unit was at any time. Gives nothing for one that is not in the replay, and as `findMoment`. */
  momentOf(guid: string, time: number): Moment | undefined {
    const track = this.targets.get(guid)?.track;
    return track && findMoment(track, time);
  }

  private findTarget(caster: string, time: number, cast?: CastMoment): Target | undefined {
    const guid = cast?.target?.guid ?? '';
    const target = this.targets.get(guid);
    if (!target) {
      return undefined;
    }
    const { name, color } = target;
    return { name, color, now: guid === caster ? undefined : this.momentOf(guid, time) };
  }
}

function describeUnit({ guid, name, role }: Track, color = ROLE_COLORS[role]): Identity {
  return { id: guid, name: role === 'player' ? namePlayer(name) : (name ?? ''), role, color };
}

/** For a target that is no unit of the replay, such as a pet. Gives an entry of a map, if there is one. */
function describeTarget(target?: Unit): [guid: string, target: Target][] {
  if (!target) {
    return [];
  }
  const { guid, name } = target;
  const color = ROLE_COLORS[isFriendly(target) ? 'friend' : 'add'];
  return [[guid, { name: isPlayer(guid) ? namePlayer(name) : name, color }]];
}

function findResources(tracks: readonly Track[]): Set<ResourceKind> {
  const samples = tracks.flatMap(({ lives }) => lives.flatMap((life) => life.samples));
  return new Set(samples.flatMap(({ resource }) => resource?.kind ?? []));
}

/** The creatures come first, and stay in the order of the log. */
function orderOf({ role, name }: Identity, playerClass = ''): string {
  return role === 'player' ? `${playerClass} ${name}` : '';
}
