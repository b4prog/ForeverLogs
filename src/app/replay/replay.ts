import type { Fight } from '../combat-log/fight';
import { findDeaths } from '../combat-log/find-deaths';
import { findMarkers, type GroundMarker } from '../combat-log/find-markers';
import { findTracks } from '../combat-log/find-tracks';
import { findMoment, type Moment, type Track } from '../combat-log/track';
import { classColor, namePlayer } from '../fight/name-player';

type Role = Track['role'];

/** A player or a creature at one time of a fight. */
export interface ReplayUnit {
  /** The GUID. */
  id: string;
  name: string;
  role: Role;
  /** As CSS has it. */
  color: string;
  /** Missing while the unit is not there, and for a player whose place the log never tells. */
  now?: Moment;
}

/** As CSS has it. A player has the color of the class instead, if the site knows it. */
export const ROLE_COLORS: Readonly<Record<Role, string>> = {
  player: 'var(--text-muted)',
  boss: 'var(--loss)',
  add: 'var(--loss)',
  friend: 'var(--gain)',
};

/** Tells where everybody was at any time of a fight. All times are in milliseconds after the pull. */
export class Replay {
  readonly duration: number;
  /** When the players died. */
  readonly deaths: readonly number[];
  readonly markers: readonly GroundMarker[];
  private readonly units: readonly { unit: ReplayUnit; track: Track }[];

  constructor(fight: Fight) {
    this.duration = fight.endTime - fight.startTime;
    this.deaths = findDeaths(fight).map(({ time }) => time);
    this.markers = findMarkers(fight);
    const classes = new Map(fight.players.map(({ guid, playerClass }) => [guid, playerClass]));
    this.units = findTracks(fight)
      .map((track) => {
        const playerClass = classes.get(track.guid);
        const unit = describeUnit(track, classColor(playerClass));
        return { track, unit, order: orderOf(unit, playerClass) };
      })
      .sort((entry, other) => entry.order.localeCompare(other.order));
  }

  /** Gives everybody who is in the fight at any time. The players are in the order of their class and name. */
  unitsAt(time: number): ReplayUnit[] {
    return this.units.map(({ unit, track }) => ({ ...unit, now: findMoment(track, time) }));
  }
}

function describeUnit({ guid, name, role }: Track, color = ROLE_COLORS[role]): ReplayUnit {
  return { id: guid, name: role === 'player' ? namePlayer(name) : (name ?? ''), role, color };
}

/** The creatures come first, and stay in the order of the log. */
function orderOf({ role, name }: ReplayUnit, playerClass = ''): string {
  return role === 'player' ? `${playerClass} ${name}` : '';
}
