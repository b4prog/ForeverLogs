import type { Fight } from './fight';
import { type AuraSpan, findAuras } from './find-auras';
import { findAuthor, timeInFight } from './hit';
import type { DispelEvent, Spell, Unit } from './log-event';
import { historyAtPull, type LogHistory } from './log-history';

/** A buff or a debuff that somebody dispelled, or that the raid could have dispelled. */
export interface Dispel {
  /** When it was dispelled, in milliseconds after the pull. If it was not, this is when it ended. */
  time: number;
  /** When the target got it, as `time`. */
  from: number;
  /** If not, it ended without any dispel. */
  isDone: boolean;
  /** If not, the raid did it or could have done it. */
  isByEnemy: boolean;
  /** Who did it. Missing if nobody did, or if the log does not tell. */
  source?: Unit;
  /** The GUID of the player who did it, also with a pet. Missing for an enemy. */
  player?: string;
  /** Who had the aura. */
  target: Unit;
  aura: Spell;
  /** What removed the aura, such as Cleanse. Missing if nothing did. */
  spell?: Spell;
}

/** A dispel and the time in which its target had the aura. The log can miss that time. */
interface Match {
  dispel: Dispel;
  span?: AuraSpan;
}

/** In milliseconds. The log can have the end of an aura this long before or after its dispel. */
const MAX_DELAY = 10;

/**
 * Finds what was dispelled and what was not, in the order of time. The log does not tell what the raid can
 * dispel, so something that it never dispelled in the fight is missing. So is an aura that is still there
 * at the end, because nobody knows what would have ended it.
 */
export function findDispels(fight: Fight): Dispel[] {
  const spans = findAuras(fight);
  const matches = findMatches(fight, spans);
  const dispelled = new Set(matches.map(({ span }) => span));
  const byRaid = matches.filter(({ dispel }) => !dispel.isByEnemy);
  const kinds = new Set(byRaid.map(({ span }) => span && kindOf(span)));
  const missed = spans
    .filter((span) => kinds.has(kindOf(span)) && !dispelled.has(span))
    .filter(({ to }) => to < fight.endTime - fight.startTime)
    .map(({ from, to: time, target, spell: aura }): Dispel => {
      return { time, from, isDone: false, isByEnemy: false, target, aura };
    });
  return [...matches.map(({ dispel }) => dispel), ...missed].sort(
    (dispel, other) => dispel.time - other.time,
  );
}

function findMatches(fight: Fight, spans: readonly AuraSpan[]): Match[] {
  const history = historyAtPull(fight);
  const ended = new Set<AuraSpan>();
  return fight.events.flatMap((event) => {
    history.add(event);
    if (event.kind !== 'dispel' || event.time > fight.endTime) {
      return [];
    }
    const time = timeInFight(event, fight);
    const span = findSpan(event, time, spans, ended);
    if (span && isNear(span.to, time)) {
      ended.add(span);
    }
    return { dispel: describe(event, time, span?.from ?? time, history), span };
  });
}

/** Finds the aura that ends with a dispel. A dispel can also remove a single stack of an aura that goes on. */
function findSpan(
  { target, removedAura }: DispelEvent,
  time: number,
  spans: readonly AuraSpan[],
  ended: ReadonlySet<AuraSpan>,
): AuraSpan | undefined {
  return spans
    .filter((span) => span.spell.id === removedAura.id && span.target.guid === target.guid)
    .filter((span) => span.from <= time + MAX_DELAY && span.to >= time - MAX_DELAY)
    .filter((span) => !ended.has(span))
    .sort((span, other) => Math.abs(span.to - time) - Math.abs(other.to - time))[0];
}

function describe(
  { source, target, spell, removedAura: aura }: DispelEvent,
  time: number,
  from: number,
  history: LogHistory,
): Dispel {
  const author = findAuthor(source, history);
  return {
    time,
    from,
    isDone: true,
    isByEnemy: !author,
    source,
    player: author?.player,
    target,
    aura,
    spell,
  };
}

function isNear(time: number, other: number): boolean {
  return Math.abs(time - other) <= MAX_DELAY;
}

/** Tells the auras apart that the raid can dispel. It cannot remove from an enemy what it can from a player. */
function kindOf({ spell, isOnEnemy }: AuraSpan): string {
  return `${spell.id.toString()} ${isOnEnemy ? 'enemy' : 'raid'}`;
}
