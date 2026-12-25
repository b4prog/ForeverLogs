import { LogReader } from './log-reader';

describe('LogReader', () => {
  it('goes on after a line that it cannot read, and counts it', () => {
    const reader = new LogReader();
    const events = [
      '12/24/2026 20:30:15.2501  WORLD_MARKER_REMOVED,3',
      '12/24/2026 20:30:15.2511  SPELL_JUGGLED,1',
      '12/24/2026 20:30:15.2521  SPELL_JUGGLED,2',
      '12/24/2026 20:30:15.2531  WORLD_MARKER_REMOVED',
      'not a line of a log',
      '12/24/2026 20:30:15.2541  WORLD_MARKER_REMOVED,4',
    ].map((line) => reader.read(line));
    expect(events.map((event) => event?.type)).toEqual([
      'WORLD_MARKER_REMOVED',
      undefined,
      undefined,
      undefined,
      undefined,
      'WORLD_MARKER_REMOVED',
    ]);
    expect([...reader.unreadLines]).toEqual([
      ['SPELL_JUGGLED', 2],
      ['WORLD_MARKER_REMOVED', 1],
      ['', 1],
    ]);
  });

  it('has nothing to report when it could read every line', () => {
    const reader = new LogReader();
    reader.read('12/24/2026 20:30:15.2501  WORLD_MARKER_REMOVED,3');
    expect(reader.unreadLines.size).toBe(0);
  });
});
