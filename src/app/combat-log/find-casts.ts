import type { Fight } from './fight';
import { findAuthor, timeInFight } from './hit';
import type {
  CastEvent,
  CastStartEvent,
  InterruptEvent,
  LogEvent,
  Place,
  Spell,
  Unit,
} from './log-event';
import { historyAtPull, type LogHistory } from './log-history';
import { isCreature, isFriendly, isPlayer } from './unit';

/** Who stopped the cast of another unit, when and how. */
export interface Interrupt {
  /** In milliseconds after the pull. */
  time: number;
  /** Missing if the log does not tell. */
  source?: Unit;
  /** The GUID of the player who did it, also with a pet. Missing for an enemy. */
  player?: string;
  /** What stopped the cast, such as Kick. */
  spell: Spell;
}

/** A spell that a player or an enemy cast, or only started to cast. */
export interface Cast {
  /** When it was finished, in milliseconds after the pull. If it was not, this is when it started. */
  time: number;
  /** When it started, as `time`. Both are the same for a spell without a cast time. */
  from: number;
  /** When its last bolt came, as `time`. Only a channel with several bolts has it later than `time`. */
  to: number;
  /** If not, the caster moved, died, was interrupted or cast something else. */
  isFinished: boolean;
  /** If not, a player cast it. */
  isByEnemy: boolean;
  /** Who cast it. Missing if the log does not tell. */
  source?: Unit;
  /** Missing for a spell without a target, and for a cast that was not finished. */
  target?: Unit;
  /** Where the caster was when the cast was finished. Missing for a cast that was not. */
  place?: Place;
  /** How many combo points it used. Missing if it used none. */
  comboPoints?: number;
  spell: Spell;
  /** A channel that somebody interrupts was already finished, because the log has it at its start. */
  interrupt?: Interrupt;
}

/** A spell that the game did not let a player cast. */
export interface FailedCast {
  /** In milliseconds after the pull. */
  time: number;
  source?: Unit;
  spell: Spell;
  /** In the language of the game. */
  reason: string;
}

/**
 * The ID of a spell. Hunters go on with this one during another cast. No other casts overlap, except that a
 * boss can cast something at once during a long cast.
 */
export const AUTO_SHOT = 75;

/** The bolts of Arcane Missiles and of Penance, for each rank. `CastEvent` tells why they matter. */
export const BOLTS: ReadonlySet<number> = new Set([
  ...[7268, 7269, 7270, 8418, 8419, 10273, 10274, 25346],
  ...[1240723, 1240724, 1240727, 1240730, 1316991, 1316993],
]);

/** In milliseconds. A bolt comes up to a second after the last one, and the next channel later. */
const MAX_BOLT_GAP = 1200;

/**
 * In milliseconds. The slowest cast in the logs took 6.3 seconds. With a higher limit, two casts would look like a
 * single long one if the log misses the start of the second.
 */
const MAX_CAST_TIME = 10_000;

/** In milliseconds. How much longer a slow spell can take than a guide tells. */
const MAX_DIFFERENCE = 5000;

/** In milliseconds. The longest channels take a minute, such as Mind Control. */
const MAX_CHANNEL_TIME = 60_000;

/** How long each spell takes to cast that takes longer than `MAX_CAST_TIME`, in milliseconds, by its ID. */
export type SlowSpells = ReadonlyMap<number, number>;

/**
 * Finds what the players and the enemies cast, in the order of time. It leaves out the casts of pets, of
 * totems and of friends of the raid, and those that can still go on at the end of the fight.
 */
export function findCasts(fight: Fight, slowSpells: SlowSpells): Cast[] {
  const finder = new CastFinder(fight, slowSpells);
  fight.events.forEach((event) => {
    finder.add(event);
  });
  return finder.finish();
}

/** The log only has those of the player who recorded it. */
export function findFailedCasts(fight: Fight): FailedCast[] {
  return fight.events.flatMap((event) =>
    event.kind === 'castFailed' && event.time <= fight.endTime
      ? {
          time: timeInFight(event, fight),
          source: event.source,
          spell: event.spell,
          reason: event.reason,
        }
      : [],
  );
}

class CastFinder {
  private readonly fight: Fight;
  private readonly slowSpells: SlowSpells;
  private readonly history: LogHistory;
  private readonly casts: Cast[] = [];
  /** What each unit casts now, by the key of `trackOf`. */
  private readonly open = new Map<string, Cast>();
  /** What each unit finished last, by the same key. */
  private readonly last = new Map<string, Cast>();

  constructor(fight: Fight, slowSpells: SlowSpells) {
    this.fight = fight;
    this.slowSpells = slowSpells;
    this.history = historyAtPull(fight);
  }

  add(event: LogEvent): void {
    this.history.add(event);
    if (event.time > this.fight.endTime) {
      return;
    }
    if (event.kind === 'castStart') {
      this.start(event);
    } else if (event.kind === 'cast') {
      this.complete(event);
    } else if (event.kind === 'interrupt') {
      this.interrupt(event);
    } else if (event.kind === 'death') {
      this.stop(event.target.guid);
    }
  }

  finish(): Cast[] {
    const end = this.fight.endTime - this.fight.startTime;
    const goingOn = new Set(
      [...this.open].flatMap(([track, cast]) =>
        this.canGoOn(cast, end) && !this.hasFinishedSince(track, cast.from) ? cast : [],
      ),
    );
    return this.casts
      .filter((cast) => !goingOn.has(cast))
      .sort((cast, other) => cast.time - other.time);
  }

  /** The last cast of the unit stays unfinished if it still goes on. */
  private start(event: CastStartEvent): void {
    const { source, spell } = event;
    const cast = source && this.addCast(event, source.guid, timeInFight(event, this.fight));
    if (cast) {
      this.open.set(trackOf(source.guid, spell), cast);
    }
  }

  private complete(event: CastEvent): void {
    const { target, spell, state } = event;
    const time = timeInFight(event, this.fight);
    const track = trackOf(state.guid, spell);
    const last = this.last.get(track);
    if (last && BOLTS.has(spell.id) && isSoonAfter(last, spell, time)) {
      last.to = time;
      return;
    }
    const cast = this.findStarted(track, spell, time) ?? this.addCast(event, state.guid, time);
    if (cast) {
      const { x, y, facing, comboPoints } = state;
      const place: Place = { x, y, facing };
      Object.assign(cast, { time, to: time, target, place, comboPoints, isFinished: true });
      this.last.set(track, cast);
      this.close(track, cast);
    }
  }

  /** The log can miss the start of the cast, such as when that was before the pull. */
  private interrupt(event: InterruptEvent): void {
    const { source, target, spell, interruptedSpell } = event;
    const time = timeInFight(event, this.fight);
    const track = trackOf(target.guid, interruptedSpell);
    const interrupted = { source: target, spell: interruptedSpell };
    const cast =
      this.findStopped(track, interruptedSpell, time) ??
      this.addCast(interrupted, target.guid, time);
    if (cast) {
      cast.interrupt = { time, source, player: findAuthor(source, this.history)?.player, spell };
      this.close(track, cast);
    }
  }

  private stop(guid: string): void {
    for (const [track, cast] of this.open) {
      if (cast.source?.guid === guid) {
        this.open.delete(track);
      }
    }
  }

  private close(track: string, cast: Cast): void {
    if (this.open.get(track) === cast) {
      this.open.delete(track);
    }
  }

  /** Finds the cast that the unit finishes now. There is none for a spell without a cast time. */
  private findStarted(track: string, spell: Spell, time: number): Cast | undefined {
    const cast = this.open.get(track);
    return cast?.spell.id === spell.id && this.canGoOn(cast, time) ? cast : undefined;
  }

  /** Whether a cast that was not finished yet can still go on now. If not, it took too long for its spell. */
  private canGoOn({ from, spell }: Cast, now: number): boolean {
    const castTime = this.slowSpells.get(spell.id);
    return now - from <= (castTime === undefined ? MAX_CAST_TIME : castTime + MAX_DIFFERENCE);
  }

  /** Finds the cast that somebody interrupts now, or the channel, which the unit already finished. */
  private findStopped(track: string, { id }: Spell, time: number): Cast | undefined {
    const last = this.last.get(track);
    const channel = last && canBeChannel(last, time) ? last : undefined;
    return [this.open.get(track), channel].find((cast) => cast?.spell.id === id && !cast.interrupt);
  }

  /**
   * If so, the unit stopped what it started to cast before. No player finishes another spell during a cast,
   * and creatures hardly ever do.
   */
  private hasFinishedSince(track: string, time: number): boolean {
    const last = this.last.get(track);
    return last !== undefined && last.to > time;
  }

  /** Adds an unfinished cast, or nothing if the site leaves out what this unit casts. */
  private addCast(
    { source, spell }: Pick<CastStartEvent, 'source' | 'spell'>,
    guid: string,
    time: number,
  ): Cast | undefined {
    const isByEnemy = this.isEnemy(guid, source);
    if (!isByEnemy && !isPlayer(guid)) {
      return undefined;
    }
    const cast = { time, from: time, to: time, isFinished: false, isByEnemy, source, spell };
    this.casts.push(cast);
    return cast;
  }

  private isEnemy(guid: string, unit?: Unit): boolean {
    const isOfRaid = unit && (isFriendly(unit) || findAuthor(unit, this.history));
    return isCreature(guid) && !isOfRaid;
  }
}

/** Tells which casts of a unit come one after the other. */
function trackOf(guid: string, { id }: Spell): string {
  return id === AUTO_SHOT ? `${guid} ${id.toString()}` : guid;
}

/** Whether a finished cast can be a channel that goes on now. The log does not tell, but it has no cast time. */
function canBeChannel({ from, time }: Cast, now: number): boolean {
  return from === time && now - time <= MAX_CHANNEL_TIME;
}

function isSoonAfter(last: Cast, spell: Spell, time: number): boolean {
  return last.spell.id === spell.id && time - last.to <= MAX_BOLT_GAP;
}
