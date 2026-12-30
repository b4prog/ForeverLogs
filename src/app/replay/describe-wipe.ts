import type { Spell } from '../combat-log/log-event';
import { formatTime } from '../fight/time-range';
import type { JournalLine } from '../mechanics/find-journal';
import type { Cause, Collapse, WipeSummary } from '../mechanics/summarize-wipe';
import { assertNever } from '../shared/assert-never';
import { describeLine, type Players } from './describe-line';

/** A sentence about a wipe. It ends with what cost lives, unless nothing did. */
export interface WipeSentence {
  words: string;
  causes: readonly NamedCause[];
}

/** Something that cost lives. */
export interface NamedCause {
  /** As the journal calls it. */
  name: string;
  /** The spell that gives the icon, or `NO_SPELL`. */
  spellId: number;
  /** When to see it in the replay, in milliseconds after the pull. */
  time: number;
  /** How many lives it cost. Missing if the words already tell that. */
  lives?: number;
}

/** Puts into words what cost lives in a wipe. */
export function describeWipe({ collapse, causes }: WipeSummary, players: Players): WipeSentence[] {
  const names = causes.map(({ line, lives }) => ({
    ...describeCause(line, players),
    lives: causes.length > 1 ? lives : undefined,
  }));
  const words = introduce(causes, collapse !== undefined);
  return [...(collapse ? [describeCollapse(collapse, players)] : []), { words, causes: names }];
}

function describeCollapse(
  { from, to, players: count, start }: Collapse,
  players: Players,
): WipeSentence {
  const seconds = Math.max(1, Math.round((to - from) / 1000));
  const length = `${seconds.toString()} ${seconds === 1 ? 'second' : 'seconds'}`;
  const words = [
    `From ${formatTime(from / 1000)} on, the raid fell apart:`,
    `${count.toString()} players died within ${length}. It started with`,
  ].join(' ');
  return { words, causes: [describeCause(start, players)] };
}

/** The words before a list of causes. There is none if nobody died before the raid fell apart. */
function introduce(causes: readonly Cause[], isBefore: boolean): string {
  if (causes.length === 0) {
    return 'Nobody died before that.';
  }
  const lives = causes.reduce((sum, cause) => sum + cause.lives, 0);
  const which = causes.length === 1 ? 'This' : 'These';
  const cost = `cost ${lives === 1 ? 'a life' : `${lives.toString()} lives`}:`;
  return isBefore ? `Before that, ${which.toLowerCase()} ${cost}` : `${which} ${cost}`;
}

/** A mechanic always has the same name here, although a line about a late death also tells whose spell it was. */
function describeCause(line: JournalLine, players: Players): NamedCause {
  const { title, spellId } = describeLine(line, players);
  const spell = findSpell(line);
  return { name: spell?.name ?? title, spellId: spell?.id ?? spellId, time: line.time };
}

/** Gives nothing if no mechanic is behind a line. */
function findSpell(line: JournalLine): Spell | undefined {
  switch (line.kind) {
    case 'mechanic':
      return line.spell;
    case 'death':
      return line.killer?.spell;
    default:
      return assertNever(line);
  }
}
