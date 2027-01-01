import { CountTimeline, type Mark, MarkTimeline, type State, StateTimeline } from './timeline';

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
      { kind: 'line', path: 'M10.000,100V0M20.000,100V0' },
      { kind: 'undone', path: 'M30.000,100V50M100.000,100V50' },
    ]);
  });

  it('tells the times, and what was not done', () => {
    expect(show(mark(3), mark(65, { isDone: false })).summary).toBe('0:03, 1:05 not finished');
    const seconds = Array.from({ length: 12 }, (_, index) => mark(index));
    expect(show(...seconds).summary).toMatch(/^0:00, 0:01, .*, 0:09 and 2 more times$/);
  });

  it('can also tell what was done', () => {
    const marks = [mark(3), mark(65, { isDone: false })];
    const timeline = new MarkTimeline(marks, 'stopped', 100_000, 'finished');
    expect(timeline.summary).toBe('0:03 finished, 1:05 stopped');
    expect(timeline.read(3)?.text).toBe('Frostbolt, finished');
    expect(timeline.read(65)?.text).toBe('Frostbolt, stopped');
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

describe('StateTimeline', () => {
  /** What a buff was like in a fight of 100 seconds. A second is also a percent. */
  const STATES: State[] = [
    { from: 0, to: 10_000, isGood: false, text: 'missing' },
    { from: 10_000, to: 40_000, isGood: true, text: 'active' },
    { from: 40_000, to: 40_500, isGood: false, text: 'missing' },
    { from: 40_500, to: 70_000, isGood: true, text: 'active' },
    { from: 70_000, to: 100_000, text: 'does not count' },
  ];

  it('is high where it was good, low where it was not, and empty where nothing counts', () => {
    expect(new StateTimeline(STATES, 100_000).shapes).toEqual([
      { kind: 'area', path: 'M10.000,100V0H40.000V100ZM40.500,100V0H70.000V100Z' },
      { kind: 'gap', path: 'M0.000,100V60H10.000V100ZM40.000,100V60H40.500V100Z' },
      { kind: 'line', path: '' },
    ]);
  });

  it('marks what happened at the start of a state', () => {
    const { shapes } = new StateTimeline(STATES, 100_000, [10_000, 40_500]);
    expect(shapes.map(({ kind }) => kind)).toEqual(['shade', 'gap', 'line']);
    expect(shapes[2]?.path).toBe('M10.000,100V0M40.500,100V0');
  });

  it('tells when it was not good, or else when it was', () => {
    expect(new StateTimeline(STATES, 100_000).summary).toBe('missing 0:00 to 0:10, 0:40');
    const good = STATES.filter(({ isGood }) => isGood !== false);
    expect(new StateTimeline(good, 100_000).summary).toBe('active 0:10 to 0:40, 0:40 to 1:10');
    expect(new StateTimeline(STATES.slice(4), 100_000).summary).toBe('');
  });

  it('tells the times of each reason why it was not good', () => {
    const states = STATES.map((state, index) => {
      return index === 2 ? { ...state, text: 'hidden', detail: 'by a wall' } : state;
    });
    const timeline = new StateTimeline(states, 100_000);
    expect(timeline.summary).toBe('missing 0:00 to 0:10; hidden 0:40');
    expect(timeline.read(40)?.text).toBe('hidden, by a wall');
  });

  it.each([
    [0, '0:00 to 0:10 missing'],
    [9.999, '0:00 to 0:10 missing'],
    [10, '0:10 to 0:40 active'],
    [40.2, '0:40 missing'],
    [100, '1:10 to 1:40 does not count'],
  ])('reads what it was like at second %d', (second, text) => {
    const reading = new StateTimeline(STATES, 100_000).read(second);
    expect(`${reading?.title ?? ''} ${reading?.text ?? ''}`).toBe(text);
    expect(reading?.second).toBe(second);
  });

  it('goes from the start of a state to the start of the next one', () => {
    const timeline = new StateTimeline(STATES, 100_000);
    expect([timeline.goOn(5, 1), timeline.goOn(10, 1), timeline.goOn(80, -1)]).toEqual([
      10, 40, 40.5,
    ]);
    expect([timeline.goOn(5, -1), timeline.goOn(70, 1)]).toEqual([undefined, undefined]);
  });
});
