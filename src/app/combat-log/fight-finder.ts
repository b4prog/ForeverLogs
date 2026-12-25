import { buildFight, type FightRecord } from './build-fight';
import type { Fight } from './fight';
import type { LogEvent } from './log-event';
import { LogHistory } from './log-history';

/**
 * In milliseconds. The killing blow and the death of the boss can come after the end of the encounter:
 * up to 34 ms after it in the known logs.
 */
const AFTERMATH = 100;

/** Finds the fights of a log, which needs all of its events in their order. */
export class FightFinder {
  private readonly history = new LogHistory();
  private record?: FightRecord;

  /** Takes the next event of the log. Gives a fight once the log is past it. */
  add(event: LogEvent): Fight | undefined {
    if (event.kind === 'header') {
      return undefined;
    }
    const fight = this.isPastFight(event) ? this.finish() : undefined;
    if (event.kind === 'encounterStart') {
      this.record = {
        start: event,
        auras: this.history.activeAuras,
        markers: this.history.placedMarkers,
        events: [],
      };
    }
    this.history.add(event);
    this.addToFight(event);
    return fight;
  }

  /** Gives the fight that is still open, if there is one. Call it after the last event of the log. */
  finish(): Fight | undefined {
    const fight = this.record && buildFight(this.record, this.history);
    this.record = undefined;
    return fight;
  }

  private isPastFight(event: LogEvent): boolean {
    const end = this.record?.end;
    return event.kind === 'encounterStart' || (!!end && event.time > end.time + AFTERMATH);
  }

  private addToFight(event: LogEvent): void {
    if (!this.record) {
      return;
    }
    this.record.events.push(event);
    if (event.kind === 'encounterEnd' && event.encounterId === this.record.start.encounterId) {
      this.record.end = event;
    }
  }
}
