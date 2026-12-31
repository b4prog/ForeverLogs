import type { Place } from '../../combat-log/log-event';
import { findMoment, findTurn, isDeadAt, type Track } from '../../combat-log/track';
import { assertNever } from '../../shared/assert-never';
import { isMelee } from '../find-avoidable';
import {
  findAreaHits,
  findMiddle,
  isAroundTarget,
  type MechanicHit,
  type Occurrence,
} from '../find-occurrences';
import type { PlayerHit } from '../find-player-hits';
import type { Mechanic, MechanicArea } from '../mechanic';

/** In milliseconds. A mechanic hits everybody whom it hits at once within this time. */
const MAX_SPREAD = 300;

/** In milliseconds. Something on the ground hits whoever stands on it every 2 seconds. */
const MAX_PAUSE = 2100;

/** In milliseconds. How often this looks at who stands on something on the ground. */
const STEP = 1000;

/**
 * In milliseconds. The log does not have the place of a player who uses up a pool at that very time. Most of them run,
 * so only a place that it has this soon before or after tells something.
 */
const MAX_USE_GAP = 150;

/**
 * In yards. Closer to the middle of a cone, the angle to a player tells nothing. The places in the log are a bit off,
 * and the game counts everybody who is so close to an enemy as in front of it.
 */
const MIN_CONE_DISTANCE = 5;

/** In degrees. If the player whom an enemy attacks is further to its side, the log has an old direction of the enemy. */
const MAX_TURN = 15;

/** A living player when a mechanic could hit, as seen from its middle. */
export interface Target {
  /** In yards. */
  distance: number;
  /** In degrees, from 0 to 180. How far the player is to the side of where the middle looks. */
  angle: number;
  /** Also if the player used up a pool. */
  isHit: boolean;
}

/** A mechanic hit a player, or freed one of a debuff. */
type Effect = Pick<MechanicHit, 'player' | 'time' | 'isAvoidable'>;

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
 * For a pool that takes a debuff away, these are the player who used it up and all who carried that debuff at the same
 * time and kept it. This needs everything that happened in the fight.
 *
 * What an enemy casts at a player gets there later than it hits, so this looks at where everybody was at the end of the
 * cast.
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
  all: readonly Occurrence[] = [],
): Target[] {
  const { mechanic, usedBy } = occurrence;
  if (mechanic.signal?.kind === 'cast' && !occurrence.place) {
    return [];
  }
  const { place, unit: middle } = findMiddle(occurrence, area);
  const middleTrack = tracks.find(({ guid }) => guid === middle?.guid);
  const players = tracks.filter(({ role, guid }) => role === 'player' && guid !== middle?.guid);
  const effects = findEffects(occurrence, area);
  /** When the game decides whom something hits that hurts at this time. */
  const decidedAt = (time: number) => (isAroundTarget(area) ? occurrence.activeFrom : time);
  const look = (player: Track, hitTime: number, isHit: boolean): Target[] => {
    const time = decidedAt(hitTime);
    const center = place ?? findPlace(middleTrack, time);
    const target = findPlace(player, time, isHit && usedBy ? MAX_USE_GAP : undefined);
    return center && target ? [{ ...measure(center, target), isHit }] : [];
  };
  const isMissed = (player: Track, time: number) =>
    ![decidedAt(time), time].some((one) => isDeadAt(player, one)) &&
    !effects.some((one) => one.player === player.guid && Math.abs(one.time - time) <= MAX_PAUSE);
  /** Those that tell something about the area. */
  const proofs = effects.filter(
    ({ isAvoidable }) => mechanic.avoidableBy !== 'others' || isAvoidable,
  );
  const targets = [
    ...proofs.flatMap(({ player, time }) =>
      players.filter(({ guid }) => guid === player).flatMap((track) => look(track, time, true)),
    ),
    ...findTimes(occurrence, effects).flatMap((time) =>
      players
        .filter((player) => isMissed(player, time) && canBeFreed(player.guid, time, mechanic, all))
        .flatMap((player) => look(player, time, false)),
    ),
  ];
  return targets.filter(({ distance }) => area.kind !== 'cone' || distance >= MIN_CONE_DISTANCE);
}

/**
 * Whether the log has an old direction of the enemy that casts something, so that nothing tells where a cone behind it
 * was. An enemy looks at the player whom it attacks, and the log then has that player at its side.
 *
 * This tells nothing about a cone in front of an enemy, which can turn to another player for it. The hits are all those
 * of the fight.
 */
export function hasOldDirection(
  tracks: readonly Track[],
  { unit, place, activeFrom }: Occurrence,
  hits: readonly PlayerHit[],
): boolean {
  const attacked = hits
    .filter((hit) => isMelee(hit) && hit.source?.guid === unit?.guid && hit.time <= activeFrom)
    .at(-1)?.player;
  const player = findPlace(
    tracks.find(({ guid }) => guid === attacked),
    activeFrom,
  );
  if (!place || !player) {
    return false;
  }
  const { distance, angle } = measure(place, player);
  return distance >= MIN_CONE_DISTANCE && angle > MAX_TURN;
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
      return distance <= area.reach && (area.isBehind ? 180 - angle : angle) <= area.angle;
    default:
      return assertNever(area);
  }
}

function findEffects(occurrence: Occurrence, area: MechanicArea): Effect[] {
  const { usedBy, to } = occurrence;
  return usedBy === undefined
    ? findAreaHits(occurrence, area)
    : [{ player: usedBy, time: to, isAvoidable: false }];
}

/** Whether a pool would have done something to a player. This is only in doubt for one that takes a debuff away. */
function canBeFreed(
  player: string,
  time: number,
  { signal }: Mechanic,
  all: readonly Occurrence[],
): boolean {
  if (signal?.kind !== 'pool' || signal.clears === undefined) {
    return true;
  }
  return all
    .filter(({ spell, unit }) => spell.id === signal.clears && unit?.guid === player)
    .some(({ from, to }) => from <= time && time < to);
}

/** Finds when to look at the players whom a mechanic does not hit. */
function findTimes({ mechanic, activeFrom, to }: Occurrence, effects: readonly Effect[]): number[] {
  if (mechanic.signal?.kind === 'ground' || mechanic.signal?.kind === 'pool') {
    const count = Math.max(0, Math.ceil((to - activeFrom - MAX_PAUSE) / STEP));
    return Array.from({ length: count }, (_, index) => activeFrom + MAX_PAUSE + index * STEP);
  }
  const times: number[] = [];
  for (const { time } of effects) {
    if (time - (times.at(-1) ?? -Infinity) > MAX_SPREAD) {
      times.push(time);
    }
  }
  return times;
}

/** Leaves out a place that can be wrong, and with a gap every place that the log does not have so soon. */
function findPlace(track: Track | undefined, time: number, maxGap?: number): Place | undefined {
  if (!track) {
    return undefined;
  }
  const moment = findMoment(track, time);
  const isUnsure = maxGap !== undefined || moment?.isGuess;
  return isUnsure && !isInLog(track, time, maxGap) ? undefined : moment;
}

/**
 * Whether the log has the place of a unit at this very time, as for a player who gets hit, or up to a number of
 * milliseconds before or after. Then it is no guess, even if the log has nothing after it for a while. The first place
 * of a life can be one, because the log can show the unit later.
 */
function isInLog({ lives }: Track, time: number, maxGap = 0): boolean {
  return lives.some(({ samples }) =>
    samples.slice(1).some((sample) => Math.abs(sample.time - time) <= maxGap),
  );
}

function measure(center: Place, { x, y }: Place): Pick<Target, 'distance' | 'angle'> {
  const [north, west] = [x - center.x, y - center.y];
  const turn = findTurn(center.facing, Math.atan2(west, north));
  return { distance: Math.hypot(north, west), angle: (Math.abs(turn) * 180) / Math.PI };
}
