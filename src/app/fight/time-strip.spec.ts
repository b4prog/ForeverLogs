import { TestBed } from '@angular/core/testing';
import type { Period } from './chart-scale';
import { type Timeline, TimeStrip } from './time-strip';

describe('TimeStrip', () => {
  /** Has these numbers from each second on, in a fight of 100 seconds. A second is also a percent. */
  function countFrom(...steps: [number, number][]): Period[] {
    return steps.map(([second, count], index) => ({
      from: second * 1000,
      to: 1000 * (steps[index + 1]?.[0] ?? 100),
      count,
    }));
  }

  const PERIODS = countFrom([0, 0], [10, 1], [20, 4], [30, 0], [60, 2], [75, 0]);

  async function render(changes: Partial<Timeline> = {}, inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(TimeStrip);
    const range = { from: 0, to: 100 };
    const timeline: Timeline = {
      unit: 'active',
      periods: PERIODS,
      duration: 100_000,
      range,
      ...changes,
    };
    Object.entries({ name: 'Renew', timeline, ...inputs }).forEach(([name, value]) => {
      fixture.componentRef.setInput(name, value);
    });
    await fixture.whenStable();
    const strip = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[role=img]');
    if (!strip) {
      throw new Error('There is no strip');
    }
    // jsdom does not have a layout.
    strip.getBoundingClientRect = () => new DOMRect(50, 0, 1000, 10);
    const pointed: (number | undefined)[] = [];
    fixture.componentInstance.pointed.subscribe((second) => pointed.push(second));
    return {
      pointed,
      summary: strip.getAttribute('aria-label'),
      path: strip.querySelector('path'),
      reading: strip.querySelector('p')?.textContent.replace(/\s+/g, ' ').trim(),
      pointer: strip.querySelector<HTMLElement>('.pointer')?.style.left,
      outside: [...strip.querySelectorAll<HTMLElement>('.outside')].map(({ style }) => [
        style.left,
        style.right,
      ]),
      /** Sends an event of a pointer that is at a second of the fight. */
      point: (type: string, second: number, pointerType = 'mouse') => {
        const clientX = 50 + second * 10;
        strip.dispatchEvent(new PointerEvent(type, { pointerType, clientX, bubbles: true }));
      },
    };
  }

  it('is higher where there were more, and never too low to see', async () => {
    const { path } = await render({}, { color: 'var(--mage)' });
    expect(path?.getAttribute('d')).toBe(
      [
        'M0,100',
        'V100.0H10.000',
        'V52.5H20.000',
        'V0.0H30.000',
        'V100.0H60.000',
        'V35.0H75.000',
        'V100.0H100.000',
        'V100Z',
      ].join(''),
    );
    expect(path?.style.fill).toBe('var(--mage)');
  });

  it('tells the times to those who do not see it', async () => {
    const { summary } = await render();
    expect(summary).toBe('Renew: 0:10 to 0:30, 1:00 to 1:15');
  });

  it.each([
    [10, '0:45 to 0:47'],
    [11, '0:45 to 0:47 and 1 more time'],
    [12, '0:45 to 0:47 and 2 more times'],
  ])('only tells the first times if there are %i', async (times, end) => {
    const steps = Array.from({ length: times }, (_, index): [number, number][] => [
      [index * 5, 1],
      [index * 5 + 2, 0],
    ]);
    const { summary } = await render({ periods: countFrom(...steps.flat()) });
    expect(summary?.startsWith('Renew: 0:00 to 0:02, 0:05 to 0:07, ')).toBe(true);
    expect(summary?.endsWith(end)).toBe(true);
  });

  it('dims what is outside of the chosen part of the fight', async () => {
    const { outside } = await render({ range: { from: 20, to: 65 } });
    expect(outside).toEqual([
      ['', '80%'],
      ['65%', ''],
    ]);
  });

  it('tells where a pointer is', async () => {
    const { point, pointed } = await render();
    point('pointermove', 25);
    point('pointermove', 130);
    point('pointerleave', 130);
    expect(pointed).toEqual([25, 100, undefined]);
  });

  it('keeps what a finger pointed at after it went up', async () => {
    const { point, pointed } = await render();
    point('pointerdown', 25, 'touch');
    point('pointerleave', 25, 'touch');
    expect(pointed).toEqual([25]);
  });

  it.each([
    ['active', 5, '0 active from 0:00 to 0:10'],
    ['active', 25, '4 active from 0:20 to 0:30'],
    // A new period starts here.
    ['active', 30, '0 active from 0:30 to 1:00'],
    ['active', 100, '0 active from 1:15 to 1:40'],
    ['stacks', 25, '4 stacks from 0:20 to 0:30'],
    ['stacks', 15, '1 stack from 0:10 to 0:20'],
  ] as const)('reads how many are %s at second %i', async (unit, second, text) => {
    const { reading, pointer } = await render({ unit }, { second, isPointed: true });
    expect(reading).toBe(text);
    expect(pointer).toBe(`${second.toString()}%`);
  });

  it('marks the exact time, even in the last second', async () => {
    const { pointer } = await render({ duration: 125_000 }, { second: 124.5 });
    expect(pointer).toBe('99.6%');
    // The chosen part of the fight goes on to its end here, but not the visitor.
    const { pointer: last } = await render({ duration: 100_800 }, { second: 100 });
    expect(parseFloat(last ?? '')).toBeCloseTo(99.21, 2);
  });

  it('only marks the time if the pointer is on another strip', async () => {
    const { reading, pointer } = await render({}, { second: 25 });
    expect(reading).toBeUndefined();
    expect(pointer).toBe('25%');
  });

  it('marks nothing without a pointer', async () => {
    const { reading, pointer } = await render();
    expect(reading).toBeUndefined();
    expect(pointer).toBeUndefined();
  });
});
