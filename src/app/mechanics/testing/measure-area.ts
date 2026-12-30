import type { Place } from '../../combat-log/log-event';
import { findMoment, findTurn, isDeadAt, type Track } from '../../combat-log/track';
import { assertNever } from '../../shared/assert-never';
import { findAreaHits, type Occurrence } from '../find-occurrences';
import type { MechanicArea } from '../mechanic';

/** In milliseconds. A mechanic hits everybody whom it hits at once within this time. */
const MAX_SPREAD = 300;

/** In milliseconds. Something on the ground hits whoever stands on it every 2 seconds. */
const MAX_PAUSE = 2100;

/** In milliseconds. How often this looks at who stands on something on the ground. */
const STEP = 1000;

/**
 * In yards. Closer to the middle of a cone, the angle to a player tells nothing. The places in the log are a bit off,
 * and the game counts everybody who is so close to an enemy as in front of it.
 */
const MIN_CONE_DISTANCE = 5;

/** A living player when a mechanic could hit, as seen from its middle. */
export interface Target {
  /** In yards. */
  distance: number;
  /** In degrees, from 0 to 180. How far the player is to the side of where the middle looks. */
  angle: number;
  isHit: boolean;
}

/** How well an area tells whom a mechanic hit. Both parts are from 0 to 1, and 0 without any player. */
export interface Fit {
  /** The part of the players whom it hit that were inside. */
  inside: number;
  /** The part of the others that were outside. */
  outside: number;
}

/**
 * Finds the players whom a mechanic hit, and all the others at each of these times.
 *
 * For something on the ground, it looks at the others every second instead, because players also run through it
 * between two hits. Nobody is one of the others soon before or after a hit.
 *
 * It leaves out the player in the middle and the one whom the enemy attacks with a frontal attack, because the
 * mechanic always hits both. It also leaves out everybody whose place the log does not tell at that time, and who is
 * too close to the middle of a cone. If the log misses a cast, such as that of an enemy in the fog, it finds nobody,
 * because the log then also misses who dodged it.
 */
export function findTargets(
  tracks: readonly Track[],
  occurrence: Occurrence,
  area: MechanicArea,
): Target[] {
  const { mechanic, source, unit, place } = occurrence;
  if (mechanic.signal?.kind === 'cast' && !place) {
    return [];
  }
  const middle = area.kind === 'circle' && area.around === 'caster' ? source : unit;
  const middleTrack = tracks.find(({ guid }) => guid === middle?.guid);
  const players = tracks.filter(({ role, guid }) => role === 'player' && guid !== middle?.guid);
  const hits = findAreaHits(occurrence, area);
  const look = (player: Track, time: number, isHit: boolean): Target[] => {
    const center = place ?? findPlace(middleTrack, time);
    const target = findPlace(player, time);
    return center && target ? [{ ...measure(center, target), isHit }] : [];
  };
  const isMissed = (player: Track, time: number) =>
    !isDeadAt(player, time) &&
    !hits.some((hit) => hit.player === player.guid && Math.abs(hit.time - time) <= MAX_PAUSE);
  /** Those that tell something about the area. */
  const proofs = hits.filter(({ isAvoidable }) => mechanic.avoidableBy !== 'others' || isAvoidable);
  const targets = [
    ...proofs.flatMap(({ player, time }) =>
      players.filter(({ guid }) => guid === player).flatMap((track) => look(track, time, true)),
    ),
    ...findTimes(occurrence, hits).flatMap((time) =>
      players
        .filter((player) => isMissed(player, time))
        .flatMap((player) => look(player, time, false)),
    ),
  ];
  return targets.filter(({ distance }) => area.kind !== 'cone' || distance >= MIN_CONE_DISTANCE);
}

export function measureFit(area: MechanicArea, targets: readonly Target[]): Fit {
  const [hit, missed] = [true, false].map((isHit) =>
    targets.filter((target) => target.isHit === isHit).map((target) => isInside(area, target)),
  );
  return { inside: findPart(hit, true), outside: findPart(missed, false) };
}

/**
 * Finds the part of the hits that are in the outer quarter of an area. If hardly any is there, the area is too
 * large. The others cannot tell this, because most of the raid is far away from most mechanics.
 */
export function measureEdge(area: MechanicArea, targets: readonly Target[]): number {
  const hits = targets.filter(({ isHit }) => isHit);
  const edges = shrink(area).map((smaller) =>
    hits.map((hit) => isInside(area, hit) && !isInside(smaller, hit)),
  );
  return Math.min(...edges.map((atEdge) => findPart(atEdge, true)));
}

/** Takes away the outer quarter, which a cone has at its end and at its sides. */
function shrink(area: MechanicArea): MechanicArea[] {
  switch (area.kind) {
    case 'circle':
      return [{ ...area, radius: area.radius * 0.75 }];
    case 'cone':
      return [
        { ...area, reach: area.reach * 0.75 },
        { ...area, angle: area.angle * 0.75 },
      ];
    default:
      return assertNever(area);
  }
}

function findPart(all: readonly boolean[] = [], wanted: boolean): number {
  return all.filter((isInside) => isInside === wanted).length / Math.max(1, all.length);
}

function isInside(area: MechanicArea, { distance, angle }: Target): boolean {
  switch (area.kind) {
    case 'circle':
      return distance <= area.radius;
    case 'cone':
      return distance <= area.reach && angle <= area.angle;
    default:
      return assertNever(area);
  }
}

/** Finds when to look at the players whom a mechanic does not hit. */
function findTimes({ mechanic, from, to }: Occurrence, hits: Occurrence['hits']): number[] {
  if (mechanic.signal?.kind === 'ground') {
    const count = Math.max(0, Math.ceil((to - from - MAX_PAUSE) / STEP));
    return Array.from({ length: count }, (_, index) => from + MAX_PAUSE + index * STEP);
  }
  const times: number[] = [];
  for (const { time } of hits) {
    if (time - (times.at(-1) ?? -Infinity) > MAX_SPREAD) {
      times.push(time);
    }
  }
  return times;
}

/** Leaves out a place that can be wrong. */
function findPlace(track: Track | undefined, time: number): Place | undefined {
  if (!track) {
    return undefined;
  }
  const moment = findMoment(track, time);
  return moment?.isGuess && !isInLog(track, time) ? undefined : moment;
}

/**
 * Whether the log has the place of a unit at this very time, as for a player who gets hit. Then it is no guess,
 * even if the log has nothing after it for a while. The first place of a life can be that of a later event.
 */
function isInLog({ lives }: Track, time: number): boolean {
  return lives.some(({ samples }) => samples.slice(1).some((sample) => sample.time === time));
}

function measure(center: Place, { x, y }: Place): Pick<Target, 'distance' | 'angle'> {
  const [north, west] = [x - center.x, y - center.y];
  const turn = findTurn(center.facing, Math.atan2(west, north));
  return { distance: Math.hypot(north, west), angle: (Math.abs(turn) * 180) / Math.PI };
}
