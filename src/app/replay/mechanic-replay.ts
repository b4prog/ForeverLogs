import type { Fight } from '../combat-log/fight';
import type { Step } from '../combat-log/find-auras';
import type { Place } from '../combat-log/log-event';
import type { Moment } from '../combat-log/track';
import { isPlayer } from '../combat-log/unit';
import {
  findAreaHits,
  findMiddle,
  isAroundTarget,
  type MechanicHit,
  type Occurrence,
} from '../mechanics/find-occurrences';
import { findPlayerHits, isTold } from '../mechanics/find-player-hits';
import type { KnownBoss, Mechanic, MechanicArea } from '../mechanics/mechanic';
import { type AreaShape, drawArea, placeArea } from './draw-area';
import type { Replay } from './replay';
import { schoolColor } from './school-color';

/**
 * In milliseconds. How long an area is there at least, because nobody would see some of them otherwise. Some hurt only
 * once, and players often wait in a pool that helps, so they use it up as soon as it does.
 */
const MIN_AREA_TIME = 500;

/** In milliseconds. How long the drawing marks a player whom something hit. */
const HIT_TIME = 1000;

/** As CSS has it. The color of what helps, whatever the school of its spell is. */
export const HELP_COLOR = 'var(--gain)';

/**
 * A sign of the drawing: for an area that hurts whoever stands in it, for one that will do so in a moment, for one
 * that helps instead, for something that a player carries, for the enemy that it links the player with, and for a
 * player whom something just hit.
 */
export type MechanicSign = 'area' | 'comingArea' | 'helpfulArea' | 'carried' | 'link' | 'hit';

interface Mark {
  /** Always the same for the same thing. */
  id: string;
  /** The color of the school, or `HELP_COLOR`, as CSS has it. */
  color: string;
  /** Where it is, or the player who has it. */
  now: Pick<Moment, 'x' | 'y' | 'isGuess'>;
}

export interface AreaMark extends Mark {
  shape: AreaShape;
  /** As in `placeArea`. */
  transform: string;
  /** Whether it hurts now, and not only in a moment. The drawing only has what helps once it does so. */
  isActive: boolean;
  /** Whether it helps whoever stands in it, instead of hurting them. */
  isHelpful: boolean;
  /** Missing if it does not lie on the ground. */
  spellId?: number;
}

/** Something that a player carries. */
export interface CarriedMark extends Mark {
  /** The GUID. */
  player: string;
  spellId: number;
  stacks: number;
  /** How many other things the player already carries. */
  position: number;
}

/** A line to the player who carries something. */
export interface LinkMark extends Mark {
  /** Where the enemy is that gave it. */
  start: Mark['now'];
}

/** A player whom something just hit. There is only one for each player. */
export type HitMark = Mark;

/** What the drawing shows of the mechanics at one time. */
export interface ShownMechanics {
  areas: readonly AreaMark[];
  links: readonly LinkMark[];
  carried: readonly CarriedMark[];
  hits: readonly HitMark[];
}

/** From when to when the drawing has something, in milliseconds after the pull. */
interface Timed {
  from: number;
  /** Infinite if it is still there at the end of the fight. */
  to: number;
}

interface TimedArea extends Timed, Pick<AreaMark, 'id' | 'color' | 'shape' | 'spellId'> {
  area: MechanicArea;
  /** When it starts to hurt. */
  activeFrom: number;
  /** Where it stays. Missing if it moves. */
  place?: Place;
  /** The GUID of the unit that it moves with. */
  middle?: string;
  /** Until when it moves. An explosion stays where it was, and so does what an enemy cast at a player. */
  movesUntil: number;
}

interface TimedCarried extends Timed, Pick<CarriedMark, 'id' | 'color' | 'player' | 'spellId'> {
  steps: readonly Step[];
  /** The enemy that the player is linked with. Missing if there is no line. */
  linkedWith?: { guid: string; firstPlace?: Place };
}

interface TimedHit extends Timed, Pick<HitMark, 'color'> {
  player: string;
}

/**
 * Tells what the drawing shows of the mechanics of a boss at any time of a fight. It finds everything once, so
 * that each picture only has to look at what is there.
 */
export class MechanicReplay {
  /** The signs that the drawing has at some time of the fight. */
  readonly signs: ReadonlySet<MechanicSign>;
  private readonly replay: Replay;
  private readonly areas: readonly TimedArea[];
  private readonly carried: readonly TimedCarried[];
  /** In the order of time. */
  private readonly hits: readonly TimedHit[];

  constructor(fight: Fight, boss: KnownBoss, occurrences: readonly Occurrence[], replay: Replay) {
    const finished = occurrences
      .filter(({ isStopped }) => !isStopped)
      .map((occurrence) => endLate(occurrence, replay.duration));
    this.replay = replay;
    this.areas = findAreas(finished, boss);
    this.carried = findCarried(finished);
    this.hits = findHits(finished, fight, boss);
    this.signs = this.findSigns();
  }

  marksAt(time: number): ShownMechanics {
    const isThere = ({ from, to }: Timed) => from <= time && time < to;
    const carried = this.carried.filter(isThere);
    return {
      areas: this.areas.filter(isThere).flatMap((area) => this.markArea(area, time)),
      links: carried.flatMap((one) => this.markLink(one, time)),
      carried: this.markCarried(carried, time),
      hits: this.markHits(this.hits.filter(isThere), time),
    };
  }

  /**
   * Looks at the drawing whenever something can appear in it: when that starts, and when the replay starts to know
   * another unit. It never knows some of them, such as a boss whom the raid did not hurt. A pool of the last seconds
   * can also start to do something only after the end of the fight, which the drawing never has.
   */
  private findSigns(): ReadonlySet<MechanicSign> {
    const starts = [...this.areas, ...this.carried, ...this.hits].map(({ from }) => from);
    const activeStarts = this.areas.map(({ activeFrom }) => activeFrom);
    const times = new Set([...starts, ...activeStarts, ...this.replay.arrivals]);
    const shown = [...times]
      .filter((time) => time <= this.replay.duration)
      .map((time) => this.marksAt(time));
    const areas = shown.flatMap((marks) => marks.areas);
    const harmful = areas.filter(({ isHelpful }) => !isHelpful);
    const signs: [MechanicSign, boolean][] = [
      ['area', harmful.some(({ isActive }) => isActive)],
      ['comingArea', harmful.some(({ isActive }) => !isActive)],
      ['helpfulArea', areas.some(({ isHelpful }) => isHelpful)],
      ['carried', shown.some(({ carried }) => carried.length > 0)],
      ['link', shown.some(({ links }) => links.length > 0)],
      ['hit', shown.some(({ hits }) => hits.length > 0)],
    ];
    return new Set(signs.flatMap(([sign, isThere]) => (isThere ? [sign] : [])));
  }

  private markArea(timed: TimedArea, time: number): AreaMark[] {
    const { id, color, shape, spellId, area, activeFrom, place, middle = '', movesUntil } = timed;
    const now = place
      ? { ...place, isGuess: false }
      : this.replay.momentOf(middle, Math.min(time, movesUntil));
    if (!now) {
      return [];
    }
    const look = { color, shape, transform: placeArea(area, now), spellId };
    return [{ id, now, ...look, isActive: time >= activeFrom, isHelpful: canHelp(area) }];
  }

  /** Gives nothing without a line, or as long as the log does not tell where one of its ends is. */
  private markLink({ id, color, player, linkedWith }: TimedCarried, time: number): LinkMark[] {
    if (!linkedWith) {
      return [];
    }
    const { guid, firstPlace } = linkedWith;
    // The replay does not have a statue, for example, because nobody can hurt it.
    const start =
      this.replay.momentOf(guid, time) ?? (firstPlace && { ...firstPlace, isGuess: false });
    const now = this.replay.momentOf(player, time);
    return start && now ? [{ id, color, start, now }] : [];
  }

  private markCarried(carried: readonly TimedCarried[], time: number): CarriedMark[] {
    const counts = new Map<string, number>();
    return carried.flatMap(({ id, color, player, spellId, steps }) => {
      const now = this.replay.momentOf(player, time);
      const position = counts.get(player) ?? 0;
      counts.set(player, position + 1);
      const stacks = countStacks(steps, time);
      return now ? { id, color, player, spellId, stacks, position, now } : [];
    });
  }

  private markHits(hits: readonly TimedHit[], time: number): HitMark[] {
    const last = new Map(hits.map(({ player, color }) => [player, color]));
    return [...last].flatMap(([id, color]) => {
      const now = this.replay.momentOf(id, time);
      return now ? { id, color, now } : [];
    });
  }
}

/**
 * What is still there when the fight ends does not end then, and does not explode. The end of a fight takes auras
 * away, sometimes in the same millisecond, but what this sets off comes too late for the replay.
 */
function endLate(occurrence: Occurrence, duration: number): Occurrence {
  return occurrence.to < duration ? occurrence : { ...occurrence, to: Infinity };
}

function findAreas(occurrences: readonly Occurrence[], { mechanics }: KnownBoss): TimedArea[] {
  const shapes = new Map(
    mechanics.flatMap(({ areas = [] }) => areas.map((area) => [area, drawArea(area)])),
  );
  const schools = findSchools(occurrences);
  return occurrences.flatMap((occurrence, index) => {
    const { mechanic, spell } = occurrence;
    return [...(mechanic.areas ?? []).entries()].flatMap(([position, area]) => {
      const shape = shapes.get(area);
      if (!shape) {
        return [];
      }
      const { place, unit } = findMiddle(occurrence, area);
      const id = `${index.toString()} ${position.toString()}`;
      const color = canHelp(area) ? HELP_COLOR : schoolColor(schools.get(area) ?? spell.school);
      const spellId = isOnGround(mechanic) ? spell.id : undefined;
      const look = { id, color, shape, spellId };
      return { ...look, area, place, middle: unit?.guid, ...findTimes(occurrence, area) };
    });
  });
}

function isOnGround({ signal }: Mechanic): boolean {
  return signal?.kind === 'ground' || signal?.kind === 'pool';
}

function canHelp(area: MechanicArea): boolean {
  return area.kind === 'circle' && area.isHelpful === true;
}

/** Finds the school of what hurts in each area, because the spell of the signal can have another one. */
function findSchools(occurrences: readonly Occurrence[]): ReadonlyMap<MechanicArea, number> {
  return new Map(
    occurrences.flatMap((occurrence) =>
      (occurrence.mechanic.areas ?? []).flatMap((area) =>
        findAreaHits(occurrence, area).map(({ spell }) => [area, spell.school] as const),
      ),
    ),
  );
}

function findTimes(
  { from, activeFrom, to }: Occurrence,
  area: MechanicArea,
): Pick<TimedArea, 'from' | 'activeFrom' | 'to' | 'movesUntil'> {
  const movesUntil = isAroundTarget(area) ? activeFrom : Infinity;
  const times =
    area.kind === 'circle' && area.isOnlyAtEnd
      ? { from, activeFrom: to, to: to + MIN_AREA_TIME, movesUntil: to }
      : { from, activeFrom, to: Math.max(to, activeFrom + MIN_AREA_TIME), movesUntil };
  // Before it helps, it would look as if it hurt in a moment.
  return canHelp(area) ? { ...times, from: times.activeFrom } : times;
}

/** Finds the debuffs that a mechanic gives to players, and what else they carry. */
function findCarried(occurrences: readonly Occurrence[]): TimedCarried[] {
  return occurrences.flatMap((occurrence, index) => {
    const { mechanic, spell, unit, source, sourcePlace: firstPlace, from, to } = occurrence;
    if (!unit || !isPlayer(unit.guid)) {
      return [];
    }
    const mark = { id: index.toString(), color: schoolColor(spell.school), spellId: spell.id };
    const linkedWith = mechanic.hasLink && source ? { guid: source.guid, firstPlace } : undefined;
    return { ...mark, player: unit.guid, steps: occurrence.stacks, linkedWith, from, to };
  });
}

/**
 * Finds the hits that the players could have avoided. Of a mechanic that they cannot avoid by themselves, these
 * are all the hits of its areas, except on the player who carries it or at whom an enemy casts it.
 */
function findHits(occurrences: readonly Occurrence[], fight: Fight, boss: KnownBoss): TimedHit[] {
  const ofAreas = occurrences
    .filter(({ mechanic }) => !mechanic.avoidableBy)
    .flatMap((occurrence) =>
      (occurrence.mechanic.areas ?? []).flatMap((area) => findSplash(occurrence, area)),
    );
  const avoidable = findPlayerHits(fight, boss).filter(({ isAvoidable }) => isAvoidable);
  return [...avoidable, ...ofAreas]
    .sort((hit, other) => hit.time - other.time)
    .map(({ time, player, spell }) => {
      return { player, from: time, to: time + HIT_TIME, color: schoolColor(spell?.school) };
    });
}

/** Finds whom an area hit besides the player whom it hits anyway, wherever the others stand. */
function findSplash(occurrence: Occurrence, area: MechanicArea): MechanicHit[] {
  const meant = [occurrence.unit, findMiddle(occurrence, area).unit].map((unit) => unit?.guid);
  return findAreaHits(occurrence, area).filter((hit) => isTold(hit) && !meant.includes(hit.player));
}

function countStacks(steps: readonly Step[], time: number): number {
  return steps.filter((step) => step.time <= time).at(-1)?.count ?? 1;
}
