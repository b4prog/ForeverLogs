import { countUntil } from '../shared/count-until';
import type { Fight } from './fight';
import { type AuraSpan, findAuras } from './find-auras';
import type { Cast } from './find-casts';
import { timeInFight } from './hit';
import type { LogEvent } from './log-event';

/** In milliseconds. The log can have the events of a cast and of its aura this far apart. */
const MAX_DELAY = 150;

/**
 * In milliseconds. A shorter aura tells nothing about its spell: a player can have stopped a channel, or the
 * aura only lasts until the next cast.
 */
const MIN_LENGTH = 1000;

/** The part of the other auras of a spell that have to look like those of a channel. */
const MIN_PART = 0.9;

/** What a unit did, or its death. */
interface Act {
  /** The GUID of the unit. */
  guid: string;
  /** In milliseconds after the pull. */
  time: number;
  /** Missing for a death, and for an attack without a spell. */
  cast?: Cast;
}

/** An aura that a unit gave somebody with a spell that has no cast time. */
interface CastAura {
  /** The ID of the spell. */
  spellId: number;
  /** The casts that started the aura or renewed it. */
  casts: Cast[];
  /** When it ended, in milliseconds after the pull. */
  end: number;
  /** Whether its caster did nothing else before the end. Missing if that tells nothing about the spell. */
  isAlone?: boolean;
}

/**
 * Tells when the channels of a fight ended, in milliseconds after the pull.
 *
 * The log does not tell which spells are channels, nor when those end. But the aura of a channel ends with
 * it, and until then its caster does nothing else than to cast it again. If that is so for nearly every aura
 * of a spell in this fight, the spell is a channel, or something that looks like one, such as Ghost Wolf.
 */
export function findChannelEnds(fight: Fight, casts: readonly Cast[]): Map<Cast, number> {
  const duration = fight.endTime - fight.startTime;
  const acts = listActs(fight, casts);
  const auras = findAuras(fight).flatMap(
    (aura) => describeAura(aura, acts.get(aura.source?.guid ?? '') ?? [], duration) ?? [],
  );
  const channels = findChannels(auras);
  // The last one counts if a cast gave several units its aura.
  const ends = auras
    .filter(({ spellId }) => channels.has(spellId))
    .sort((aura, other) => aura.end - other.end)
    .flatMap(({ casts: starts, end }) => starts.map((cast) => [cast, end] as const));
  const withBolts = casts.filter(({ time, to }) => to > time);
  return new Map([...ends, ...withBolts.map((cast) => [cast, cast.to] as const)]);
}

/** Gives the acts of each unit, by GUID and in the order of time. */
function listActs(fight: Fight, casts: readonly Cast[]): Map<string, Act[]> {
  const spells = casts.flatMap((cast) =>
    cast.source ? { guid: cast.source.guid, time: cast.from, cast } : [],
  );
  const others = fight.events.flatMap((event) => {
    const guid = findActor(event);
    return guid === undefined ? [] : { guid, time: timeInFight(event, fight) };
  });
  const acts = new Map<string, Act[]>();
  for (const act of [...spells, ...others].sort((one, other) => one.time - other.time)) {
    const list = acts.get(act.guid) ?? [];
    list.push(act);
    acts.set(act.guid, list);
  }
  return acts;
}

/** Tells who attacked without a spell, or who died. */
function findActor(event: LogEvent): string | undefined {
  if (event.kind === 'death') {
    return event.feigned ? undefined : event.target.guid;
  }
  const isAttack = event.type === 'SWING_DAMAGE' || event.type === 'SWING_MISSED';
  return isAttack ? event.source?.guid : undefined;
}

/** Gives nothing for an aura that comes from something else than such a spell. */
function describeAura(
  { spell, from, to, renewals }: AuraSpan,
  acts: readonly Act[],
  duration: number,
): CastAura | undefined {
  // A cast after the end of the aura cannot have given it, or a channel would end before it starts.
  const casts = [from, ...renewals]
    .flatMap((time) => findWithin(acts, time - MAX_DELAY, Math.min(time + MAX_DELAY, to)))
    .flatMap(({ cast }) => (cast?.spell.id === spell.id && isInstant(cast) ? cast : []));
  if (casts.length === 0) {
    return undefined;
  }
  const isAlone = findWithin(acts, from + MAX_DELAY + 1, to - MAX_DELAY - 1).every(
    ({ cast }) => cast && casts.includes(cast),
  );
  const tellsNothing = to - from < MIN_LENGTH || to >= duration;
  return { spellId: spell.id, casts, end: to, isAlone: tellsNothing ? undefined : isAlone };
}

/** Finds what a unit did from one time to another one, with both of them. All are whole milliseconds. */
function findWithin(acts: readonly Act[], from: number, to: number): Act[] {
  const count = (time: number) => countUntil(acts, time, (act) => act.time);
  return acts.slice(count(from - 1), count(to));
}

function isInstant({ from, time, isFinished }: Cast): boolean {
  return isFinished && from === time;
}

/** Finds the spells that are channels, by ID. */
function findChannels(auras: readonly CastAura[]): Set<number> {
  const spells = new Map<number, { count: number; alone: number }>();
  for (const { spellId, isAlone } of auras) {
    if (isAlone !== undefined) {
      const { count, alone } = spells.get(spellId) ?? { count: 0, alone: 0 };
      spells.set(spellId, { count: count + 1, alone: alone + (isAlone ? 1 : 0) });
    }
  }
  return new Set(
    [...spells].flatMap(([id, { count, alone }]) => (alone >= MIN_PART * count ? id : [])),
  );
}
