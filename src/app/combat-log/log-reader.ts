import type { LogEvent } from './log-event';
import { LogFormatError } from './log-fields';
import { readEvent } from './read-event';

/** Reads the lines of a log, and remembers those that it could not read. */
export class LogReader {
  private readonly unread = new Map<string, number>();

  /** How many lines could not be read, by type of event. The type is empty if a line has none. */
  get unreadLines(): ReadonlyMap<string, number> {
    return this.unread;
  }

  /** The event of a line, or `undefined` if the line cannot be read. */
  read(line: string): LogEvent | undefined {
    try {
      return readEvent(line);
    } catch (error) {
      if (!(error instanceof LogFormatError)) {
        throw error;
      }
      const type = / {2}([A-Z_]+)/.exec(line)?.[1] ?? '';
      this.unread.set(type, (this.unread.get(type) ?? 0) + 1);
      return undefined;
    }
  }
}
