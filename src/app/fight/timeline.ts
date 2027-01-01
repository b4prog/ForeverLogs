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
  /**
   * An area that has the color of the strip, a lighter one, or lines. The last two are for what was not as it should
   * be: a low area or low lines, which can have a color of their own.
   */
  kind: 'area' | 'shade' | 'line' | 'gap' | 'undone';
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

/** A part of the fight in which something did not change, such as that a buff was missing. */
export interface State {
  /** In milliseconds after the pull. */
  from: number;
  to: number;
  /** Whether it was as it should be. Missing for what does not matter. */
  isGood?: boolean;
  /** Tells what it was like, such as `missing`. */
  text: string;
  /** Tells more to those who read this part, such as `about 35 rage lost`. */
  detail?: string;
}

/** In percent of the height. A single one is still easy to see where there can be many. */
const MIN_HEIGHT = 30;

/** In percent of the height. What was not done is lower than the rest, but still easy to see. */
const UNDONE_HEIGHT = 50;

/** In percent of the height. It is lower than what was good, so that the color alone does not tell them apart. */
const GAP_HEIGHT = 40;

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

  private findPosition(second: number): number {
    return findPosition(this.counts.periods, second);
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
  private readonly done: string;
  /** Without those that several marks have. */
  private readonly times: readonly number[];

  /** The marks are in the order of time. The other texts tell that one was not done, or that it was. */
  constructor(marks: readonly Mark[], undone: string, duration: number, done = '') {
    this.marks = marks;
    this.undone = undone;
    this.done = done;
    this.duration = duration;
    this.times = [...new Set(marks.map(({ time }) => time))];
    this.shapes = [
      { kind: 'shade', path: marks.map((mark) => drawShade(mark, duration)).join('') },
      { kind: 'line', path: drawLines(marks, true, duration) },
      { kind: 'undone', path: drawLines(marks, false, duration) },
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
    const state = isDone ? this.done : this.undone;
    return [text, state].filter((part) => part).join(separator);
  }
}

/** Shows when something was as it should be, and when it was not. */
export class StateTimeline implements Timeline {
  readonly duration: number;
  readonly shapes: readonly Shape[];
  readonly summary: string;
  private readonly states: readonly State[];

  /**
   * The states are in the order of time, and cover the whole fight. If something happened at their start, such as a
   * cast, a line marks each of these times, in milliseconds.
   */
  constructor(states: readonly State[], duration: number, starts: readonly number[] = []) {
    this.states = states;
    this.duration = duration;
    const draw = (isGood: boolean, height: number) =>
      states
        .filter((state) => state.isGood === isGood)
        .map((state) => drawBlock(state, height, duration))
        .join('');
    this.shapes = [
      { kind: starts.length > 0 ? 'shade' : 'area', path: draw(true, 100) },
      { kind: 'gap', path: draw(false, GAP_HEIGHT) },
      { kind: 'line', path: starts.map((time) => drawLine(time, 100, duration)).join('') },
    ];
    const bad = states.filter(({ isGood }) => isGood === false);
    this.summary = summarizeStates(bad.length > 0 ? bad : states.filter(({ isGood }) => isGood));
  }

  /** Such as `0:32 to 1:10 missing`. */
  read(second: number): Reading | undefined {
    const state = this.states[this.findPosition(second)];
    const text = [state?.text, state?.detail].filter((part) => part).join(', ');
    return state && { title: formatState(state), text, second };
  }

  /** Goes to the start of a state. */
  goOn(second: number, step: -1 | 1): number | undefined {
    const state = this.states[this.findPosition(second) + step];
    return state && state.from / 1000;
  }

  private findPosition(second: number): number {
    return findPosition(this.states, second);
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
  return from < time ? drawBlock({ from, to: time }, SHADE_HEIGHT, duration) : '';
}

/** Draws those that were done, or those that were not. */
function drawLines(marks: readonly Mark[], areDone: boolean, duration: number): string {
  return marks
    .filter(({ isDone }) => isDone === areDone)
    .map(({ time }) => drawLine(time, areDone ? 100 : UNDONE_HEIGHT, duration))
    .join('');
}

/** The height is in percent. */
function drawLine(time: number, height: number, duration: number): string {
  return `M${toPlace(time, duration)},100V${(100 - height).toString()}`;
}

/** The height is in percent. */
function drawBlock({ from, to }: Pick<Period, 'from' | 'to'>, height: number, duration: number) {
  return `${drawLine(from, height, duration)}H${toPlace(to, duration)}V100Z`;
}

/** Finds the period that has a second of the fight. The last one also has the very end. */
function findPosition(periods: readonly Pick<Period, 'to'>[], second: number): number {
  const time = Math.round(1000 * second);
  const position = periods.findIndex(({ to }) => time < to);
  return position < 0 ? periods.length - 1 : position;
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
export function listTimes(times: readonly string[]): string {
  const names = times.slice(0, MAX_TIMES).join(', ');
  const rest = times.length - MAX_TIMES;
  const others = rest === 1 ? '1 more time' : `${formatWhole(rest)} more times`;
  return rest > 0 ? `${names} and ${others}` : names;
}

function formatPeriod({ from, to }: Pick<Period, 'from' | 'to'>): string {
  return `${formatTime(from / 1000)} to ${formatTime(to / 1000)}`;
}

/** Tells the times of each text, such as `full bar 0:32 to 0:45, 1:10; change of stance 1:05 to 1:06`. */
function summarizeStates(states: readonly State[]): string {
  const texts = new Set(states.map(({ text }) => text));
  return [...texts]
    .map((text) => {
      const times = states.filter((state) => state.text === text).map(formatState);
      return `${text} ${listTimes(times)}`;
    })
    .join('; ');
}

/** Tells the time only once if the state did not even last a second. */
function formatState(state: State): string {
  const [from, to] = [formatTime(state.from / 1000), formatTime(state.to / 1000)];
  return from === to ? from : formatPeriod(state);
}
