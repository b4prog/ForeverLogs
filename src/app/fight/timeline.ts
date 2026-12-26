import type { Counts, Period } from './chart-scale';
import { formatWhole } from './format-number';
import { formatTime } from './time-range';

/** What a strip shows of a fight, such as when a player had a buff. */
export interface Timeline {
  /** The duration of the fight, in milliseconds. */
  readonly duration: number;
  readonly shapes: readonly Shape[];
  /** Tells the times to those who do not see them, such as `0:10 to 0:32, 1:10 to 1:25`. */
  readonly summary: string;
  /** Tells what was there at a second of the fight. */
  read: (second: number) => Reading | undefined;
  /** The second where something comes before this one, with -1, or after it, with 1. */
  goOn: (second: number, step: -1 | 1) => number | undefined;
}

/** A part of the drawing. Its path is in a square of 100 by 100, which the strip stretches. */
export interface Shape {
  /** An area that has the color of the strip, a lighter one, or lines. */
  kind: 'area' | 'shade' | 'line';
  path: string;
}

/** What the visitor reads, such as `3 active from 0:32 to 1:10`. */
export interface Reading {
  /** The most important part, which comes first. */
  title: string;
  text: string;
  /** The spell that the text begins with. Missing if there is none. */
  spellId?: number;
  /** Where the visitor reads it, in seconds after the pull. */
  second: number;
}

/** Something that happened at a time, such as a cast. */
export interface Mark {
  /** In milliseconds after the pull. */
  time: number;
  /** When it began, as `time`. Both are the same if it took no time. */
  from: number;
  /** If not, somebody only began it or missed it. */
  isDone: boolean;
  /** Tells what it was, such as `Frostbolt on Frost Warden`. */
  text: string;
  /** The spell that the text begins with. Missing if there is none. */
  spellId?: number;
}

/** In percent of the height. A single one is still easy to see where there can be many. */
const MIN_HEIGHT = 30;

/** In percent of the height. What was not done is lower than the rest, but still easy to see. */
const UNDONE_HEIGHT = 50;

/** In percent of the height. The time that something took is lower than its end. */
const SHADE_HEIGHT = 50;

/** With more of them, nobody would listen to all of these times. */
const MAX_TIMES = 10;

/** Shows how many there were at each time. It is higher where there were more. */
export class CountTimeline implements Timeline {
  readonly duration: number;
  readonly shapes: readonly Shape[];
  readonly summary: string;
  private readonly counts: Counts;

  constructor(counts: Counts, duration: number) {
    this.counts = counts;
    this.duration = duration;
    this.shapes = [{ kind: 'area', path: drawPeriods(counts.periods, duration) }];
    this.summary = listTimes(joinPeriods(counts.periods).map(formatPeriod));
  }

  /** Such as `3 active from 0:32 to 1:10`. */
  read(second: number): Reading | undefined {
    const period = this.counts.periods[this.findPosition(second)];
    return (
      period && {
        title: formatWhole(period.count),
        text: `${this.nameUnit(period)} from ${formatPeriod(period)}`,
        second,
      }
    );
  }

  /** Goes to the start of a period. */
  goOn(second: number, step: -1 | 1): number | undefined {
    const period = this.counts.periods[this.findPosition(second) + step];
    return period && period.from / 1000;
  }

  /** Finds the period that has a second of the fight. The last one also has the very end. */
  private findPosition(second: number): number {
    const time = Math.round(1000 * second);
    const position = this.counts.periods.findIndex(({ to }) => time < to);
    return position < 0 ? this.counts.periods.length - 1 : position;
  }

  private nameUnit({ count }: Period): string {
    return this.counts.unit === 'stacks' && count === 1 ? 'stack' : this.counts.unit;
  }
}

/** Shows single things that happened, and how long each of them took. */
export class MarkTimeline implements Timeline {
  readonly duration: number;
  readonly shapes: readonly Shape[];
  readonly summary: string;
  private readonly marks: readonly Mark[];
  private readonly undone: string;
  /** Without those that several marks have. */
  private readonly times: readonly number[];

  /** The marks are in the order of time. The other text tells that one was not done. */
  constructor(marks: readonly Mark[], undone: string, duration: number) {
    this.marks = marks;
    this.undone = undone;
    this.duration = duration;
    this.times = [...new Set(marks.map(({ time }) => time))];
    this.shapes = [
      { kind: 'shade', path: marks.map((mark) => drawShade(mark, duration)).join('') },
      { kind: 'line', path: marks.map((mark) => drawLine(mark, duration)).join('') },
    ];
    this.summary = listTimes(
      marks.map((mark) => this.addState(formatTime(mark.time / 1000), mark, ' ')),
    );
  }

  /** Reads the mark that is the nearest, such as `0:32 Frostbolt on Frost Warden`. */
  read(second: number): Reading | undefined {
    const time = this.times[this.findNearest(second)];
    const [mark, ...others] = this.marks.filter((other) => other.time === time);
    if (!mark) {
      return undefined;
    }
    const text = this.addState(mark.text, mark, ', ');
    return {
      title: formatTime(mark.time / 1000),
      text: others.length > 0 ? `${text} and ${formatWhole(others.length)} more` : text,
      spellId: mark.spellId,
      second: mark.time / 1000,
    };
  }

  goOn(second: number, step: -1 | 1): number | undefined {
    const time = this.times[this.findNearest(second) + step];
    return time === undefined ? undefined : time / 1000;
  }

  private findNearest(second: number): number {
    const distances = this.times.map((time) => Math.abs(time - 1000 * second));
    return distances.indexOf(Math.min(...distances));
  }

  private addState(text: string, { isDone }: Mark, separator: string): string {
    const parts = isDone ? [text] : [text, this.undone];
    return parts.filter((part) => part).join(separator);
  }
}

function drawPeriods(periods: readonly Period[], duration: number): string {
  const highest = Math.max(...periods.map(({ count }) => count));
  const steps = periods.map(({ to, count }) => {
    const height = count > 0 ? MIN_HEIGHT + ((100 - MIN_HEIGHT) * count) / highest : 0;
    return `V${(100 - height).toFixed(1)}H${toPlace(to, duration)}`;
  });
  return `M0,100${steps.join('')}V100Z`;
}

function drawShade({ from, time }: Mark, duration: number): string {
  const top = (100 - SHADE_HEIGHT).toString();
  return from < time
    ? `M${toPlace(from, duration)},100V${top}H${toPlace(time, duration)}V100Z`
    : '';
}

function drawLine({ time, isDone }: Mark, duration: number): string {
  return `M${toPlace(time, duration)},100V${isDone ? '0' : (100 - UNDONE_HEIGHT).toString()}`;
}

function toPlace(time: number, duration: number): string {
  return ((100 * time) / duration).toFixed(3);
}

/** Puts together the periods without a gap in which there was at least one. */
function joinPeriods(periods: readonly Period[]): Period[] {
  const times: Period[] = [];
  for (const period of periods.filter(({ count }) => count > 0)) {
    const last = times.at(-1);
    if (last?.to === period.from) {
      last.to = period.to;
    } else {
      times.push({ ...period });
    }
  }
  return times;
}

/** Such as `0:00 to 0:32, 1:10 to 1:25 and 2 more times`. */
function listTimes(times: readonly string[]): string {
  const names = times.slice(0, MAX_TIMES).join(', ');
  const rest = times.length - MAX_TIMES;
  const others = rest === 1 ? '1 more time' : `${formatWhole(rest)} more times`;
  return rest > 0 ? `${names} and ${others}` : names;
}

function formatPeriod({ from, to }: Period): string {
  return `${formatTime(from / 1000)} to ${formatTime(to / 1000)}`;
}
