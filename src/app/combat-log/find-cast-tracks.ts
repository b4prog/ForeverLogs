import type { CastPhase, CastState } from './cast-track';
import type { Fight } from './fight';
import { AUTO_SHOT, type Cast, findCasts, type SlowSpells } from './find-casts';
import { findChannelEnds } from './find-channels';
import type { Spell, Unit } from './log-event';

/** In milliseconds. The replay names a spell for this long, unless the unit casts another one. */
const RECENT = 3000;

/** In milliseconds. Nobody could read the name of a spell if the next one took its place so soon. */
const AT_ONCE = 500;

/** How many other spells a unit can have cast at once with one. */
const MAX_OTHERS = 3;

/** A cast, with what the rest of the fight tells about it. */
interface Entry {
  cast: Cast;
  /** When the cast or the channel ended, in milliseconds after the pull. */
  end: number;
  /** As `CastPhase` has it. */
  castTime?: number;
}

/**
 * Finds what the players and the enemies cast at any time of a fight, by GUID. It leaves out Auto Shot,
 * because a hunter goes on with it during everything else.
 */
export function findCastTracks(fight: Fight, slowSpells: SlowSpells): Map<string, CastPhase[]> {
  const casts = findCasts(fight, slowSpells);
  const channelEnds = findChannelEnds(fight, casts);
  const castTimes = new Map(
    casts.filter(isTimed).map(({ spell, from, time }) => [spell.id, time - from]),
  );
  const units = new Map<string, Entry[]>();
  for (const cast of [...casts].sort((one, other) => one.from - other.from)) {
    const { source, spell, from, time, interrupt } = cast;
    if (source && spell.id !== AUTO_SHOT) {
      const entries = units.get(source.guid) ?? [];
      entries.push({
        cast,
        end: interrupt?.time ?? channelEnds.get(cast) ?? time,
        castTime: isTimed(cast) ? time - from : castTimes.get(spell.id),
      });
      units.set(source.guid, entries);
    }
  }
  return new Map([...units].map(([guid, entries]) => [guid, listPhases(entries)]));
}

/** Whether the log has the start and the end of a cast. */
function isTimed({ from, time }: Cast): boolean {
  return time > from;
}

/** Gives what one unit does. Each phase ends when the unit begins with another spell. */
function listPhases(entries: readonly Entry[]): CastPhase[] {
  const visible = leaveOutHidden(entries);
  return visible
    .flatMap((entry, index) => {
      const next = visible[index + 1]?.cast.from ?? Infinity;
      const others = visible.slice(Math.max(0, index - MAX_OTHERS), index);
      return describe(entry, others).map((phase) => ({ ...phase, to: Math.min(phase.to, next) }));
    })
    .filter(({ from, to }) => to > from);
}

/** Leaves out what a boss does during a cast, because the bar of that cast has to go on. */
function leaveOutHidden(entries: readonly Entry[]): Entry[] {
  const visible: Entry[] = [];
  let busyUntil = 0;
  for (const entry of entries) {
    if (entry.cast.from >= busyUntil) {
      visible.push(entry);
      busyUntil = isInstant(entry.cast) ? busyUntil : entry.end;
    }
  }
  return visible;
}

/** Such as most spells, and a channel. */
function isInstant({ from, time, isFinished }: Cast): boolean {
  return isFinished && from === time;
}

/** Gives what a unit does with a spell, and then what became of it. The others are what it cast before. */
function describe({ cast, end, castTime }: Entry, others: readonly Entry[]): CastPhase[] {
  const { from, time, interrupt } = cast;
  const since = interrupt?.time ?? time;
  const work = isInstant(cast)
    ? { state: 'channeling' as const }
    : { state: 'casting' as const, castTime };
  const state = findOutcome(cast);
  const casts = state === 'finished' ? [...findCastsAtOnce(cast, others), cast] : [cast];
  return [
    { ...work, from, to: end, since: from, spells: [cast.spell], target: cast.target },
    {
      ...{ state, from: end, to: since + RECENT, since },
      ...{ spells: listSpells(casts), target: findSharedTarget(casts) },
    },
  ];
}

function findOutcome({ isFinished, interrupt }: Cast): CastState {
  if (interrupt) {
    return 'interrupted';
  }
  return isFinished ? 'finished' : 'unfinished';
}

/** Gives those of the others that the unit finished at nearly the same time as a cast. */
function findCastsAtOnce(cast: Cast, others: readonly Entry[]): Cast[] {
  return others
    .map((other) => other.cast)
    .filter((other) => findOutcome(other) === 'finished' && cast.time - other.time <= AT_ONCE);
}

/** Gives each spell once, because a spell can have several IDs with the same name. */
function listSpells(casts: readonly Cast[]): Spell[] {
  return [...new Map(casts.map(({ spell }) => [spell.name, spell])).values()];
}

/** Gives none for casts on different targets, because the replay shows one target for all their spells. */
function findSharedTarget(casts: readonly Cast[]): Unit | undefined {
  const targets = casts.flatMap(({ target }) => target ?? []);
  return new Set(targets.map(({ guid }) => guid)).size > 1 ? undefined : targets.at(-1);
}
