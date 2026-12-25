import { buildFight, type FightRecord, type FoundFight } from './build-fight';
import type { EncounterStartEvent, HeaderEvent, LogEvent } from './log-event';
import { LogHistory } from './log-history';

/**
 * In milliseconds. The killing blow and the death of the boss can come after the end of the encounter:
 * up to 34 ms after it in the known logs.
 */
const AFTERMATH = 100;

/** Finds the fights of a log, which needs all of its lines in their order. */
export class FightFinder {
  private readonly history: LogHistory;
  private readonly headers: HeaderEvent[] = [];
  private record?: FightRecord;
  private skipped = 0;

  constructor(history = new LogHistory()) {
    this.history = history;
  }

  /**
   * How many fights were left out because Advanced Combat Logging was off. Such a log does not have
   * their damage.
   */
  get skippedFights(): number {
    return this.skipped;
  }

  /**
   * Takes the next line of the log, with its event unless the line cannot be read. Gives a fight once
   * the log is past it.
   */
  add(text: string, event?: LogEvent): FoundFight | undefined {
    if (!event) {
      // The site keeps the line: a later version may be able to read it.
      this.record?.lines.push({ text });
      return undefined;
    }
    if (event.kind === 'header') {
      this.headers.push(event);
      return undefined;
    }
    const fight = this.isPastFight(event) ? this.finish() : undefined;
    if (event.kind === 'encounterStart') {
      this.start(event);
    }
    this.history.add(event);
    this.addToFight(text, event);
    return fight;
  }

  /** Gives the fight that is still open, if there is one. Call it after the last line of the log. */
  finish(): FoundFight | undefined {
    const fight = this.record && buildFight(this.record);
    this.record = undefined;
    return fight;
  }

  private isPastFight(event: LogEvent): boolean {
    const end = this.record?.end;
    return event.kind === 'encounterStart' || (!!end && event.time > end.time + AFTERMATH);
  }

  private start(event: EncounterStartEvent): void {
    if (!this.isAdvanced(event)) {
      this.skipped += 1;
      return;
    }
    this.record = { history: this.history.copy(), start: event, lines: [] };
  }

  /**
   * Whether the recording that has this event was advanced. The time tells which one that is, because
   * the header of a recording can come before the last events of the previous one.
   */
  private isAdvanced({ time }: LogEvent): boolean {
    const header = this.headers.filter((start) => start.time <= time).at(-1);
    return header?.advanced ?? true;
  }

  private addToFight(text: string, event: LogEvent): void {
    if (!this.record) {
      return;
    }
    this.record.lines.push({ text, event });
    if (event.kind === 'encounterEnd' && event.encounterId === this.record.start.encounterId) {
      this.record.end = event;
    }
  }
}
