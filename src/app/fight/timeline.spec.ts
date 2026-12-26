import { CountTimeline, type Mark, MarkTimeline } from './timeline';

describe('CountTimeline', () => {
  it.each([
    ['active', 0, '1 active from 0:00 to 0:10'],
    ['active', 10, '2 active from 0:10 to 0:20'],
    ['stacks', 9.9, '1 stack from 0:00 to 0:10'],
    ['stacks', 20, '2 stacks from 0:10 to 0:20'],
  ] as const)('reads the number of %s at second %d', (unit, second, text) => {
    const periods = [1, 2].map((count, index) => {
      return { from: index * 10_000, to: (index + 1) * 10_000, count };
    });
    const reading = new CountTimeline({ unit, periods }, 20_000).read(second);
    expect(`${reading?.title ?? ''} ${reading?.text ?? ''}`).toBe(text);
    expect(reading?.second).toBe(second);
  });
});

describe('MarkTimeline', () => {
  /** A mark at a second of a fight of 100 seconds. A second is also a percent. */
  function mark(second: number, changes: Partial<Mark> = {}): Mark {
    const time = second * 1000;
    return { time, from: time, isDone: true, text: 'Frostbolt', ...changes };
  }

  function show(...marks: Mark[]): MarkTimeline {
    return new MarkTimeline(marks, 'not finished', 100_000);
  }

  it('has a line for each mark, after the time that it took', () => {
    const { shapes } = show(
      mark(10),
      mark(20, { from: 17_500 }),
      mark(30, { isDone: false }),
      mark(100, { from: 90_000, isDone: false }),
    );
    expect(shapes).toEqual([
      { kind: 'shade', path: 'M17.500,100V50H20.000V100ZM90.000,100V50H100.000V100Z' },
      { kind: 'line', path: 'M10.000,100V0M20.000,100V0M30.000,100V50M100.000,100V50' },
    ]);
  });

  it('tells the times, and what was not done', () => {
    expect(show(mark(3), mark(65, { isDone: false })).summary).toBe('0:03, 1:05 not finished');
    const seconds = Array.from({ length: 12 }, (_, index) => mark(index));
    expect(show(...seconds).summary).toMatch(/^0:00, 0:01, .*, 0:09 and 2 more times$/);
  });

  it.each([
    [0, 10, '0:10 Frostbolt'],
    [14, 10, '0:10 Frostbolt'],
    [16, 20, '0:20 Fireball, not finished'],
    [99, 20, '0:20 Fireball, not finished'],
  ])('reads the mark that is nearest to second %i', (second, place, text) => {
    const timeline = show(mark(10), mark(20, { text: 'Fireball', isDone: false }));
    const reading = timeline.read(second);
    expect(`${reading?.title ?? ''} ${reading?.text ?? ''}`).toBe(text);
    expect(reading?.second).toBe(place);
  });

  it('tells how many there are at the same time', () => {
    const timeline = show(mark(10), mark(10, { text: 'Fireball' }), mark(10), mark(11), mark(11));
    expect(timeline.read(9)).toMatchObject({ title: '0:10', text: 'Frostbolt and 2 more' });
    expect(timeline.read(11)).toMatchObject({ title: '0:11', text: 'Frostbolt and 1 more' });
    // They are a single step for the keyboard.
    expect(timeline.goOn(9, 1)).toBe(11);
  });

  it('gives the spell of the mark that it reads', () => {
    const timeline = show(mark(10, { spellId: 10157 }), mark(20));
    expect([5, 20].map((second) => timeline.read(second)?.spellId)).toEqual([10157, undefined]);
  });

  it('can read a mark that has nothing else to tell', () => {
    expect(show(mark(10, { text: '' })).read(0)?.text).toBe('');
    expect(show(mark(10, { text: '', isDone: false })).read(0)?.text).toBe('not finished');
  });

  it('stops at the first one and at the last one', () => {
    const timeline = show(mark(10), mark(20.5), mark(30));
    expect([timeline.goOn(20, -1), timeline.goOn(10, 1), timeline.goOn(20, 1)]).toEqual([
      10, 20.5, 30,
    ]);
    expect([timeline.goOn(3, -1), timeline.goOn(80, 1)]).toEqual([undefined, undefined]);
  });

  it('has nothing to read without any mark', () => {
    const timeline = show();
    expect([timeline.summary, timeline.read(5), timeline.goOn(5, 1)]).toEqual([
      '',
      undefined,
      undefined,
    ]);
  });
});
