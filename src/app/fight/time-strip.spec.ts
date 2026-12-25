import { TestBed } from '@angular/core/testing';
import type { Counts, Period } from './chart-scale';
import { TimeStrip } from './time-strip';
import { CountTimeline, MarkTimeline } from './timeline';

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

  async function render(
    changes: Partial<Counts & { duration: number }> = {},
    inputs: Record<string, unknown> = {},
  ) {
    const fixture = TestBed.createComponent(TimeStrip);
    const counts: Counts = { unit: 'active', periods: PERIODS, ...changes };
    const timeline = new CountTimeline(counts, changes.duration ?? 100_000);
    const range = { from: 0, to: 100 };
    Object.entries({ name: 'Renew', timeline, range, ...inputs }).forEach(([name, value]) => {
      fixture.componentRef.setInput(name, value);
    });
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const strip = page.querySelector('.strip');
    const slider = page.querySelector('input');
    if (!strip || !slider) {
      throw new Error('There is no strip');
    }
    // jsdom does not have a layout.
    strip.getBoundingClientRect = () => new DOMRect(50, 0, 1000, 10);
    const component = fixture.componentInstance;
    const pointed: (number | undefined)[] = [];
    const focused: (number | undefined)[] = [];
    const moved: number[] = [];
    component.pointed.subscribe((second) => pointed.push(second));
    component.focused.subscribe((second) => focused.push(second));
    component.moved.subscribe((step) => moved.push(step));
    return {
      component,
      slider,
      pointed,
      focused,
      moved,
      summary: slider.getAttribute('aria-label'),
      value: () => slider.getAttribute('aria-valuetext'),
      drawing: strip.querySelector('svg'),
      paths: [...strip.querySelectorAll('path')].map((path) => path.getAttribute('d')),
      reading: page.querySelector('p')?.textContent.replace(/\s+/g, ' ').trim(),
      readingStyle: page.querySelector('p')?.style,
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
      /** Presses a key on the slider. Tells whether the browser still does what it does with that key. */
      press: async (key: string, modifiers: KeyboardEventInit = {}) => {
        const event = new KeyboardEvent('keydown', { key, cancelable: true, ...modifiers });
        slider.dispatchEvent(event);
        await fixture.whenStable();
        return !event.defaultPrevented;
      },
    };
  }

  it('is higher where there were more, and never too low to see', async () => {
    const { drawing, paths } = await render({}, { color: 'var(--mage)' });
    expect(paths).toEqual([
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
    ]);
    expect(drawing?.style.color).toBe('var(--mage)');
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
    const { outside } = await render({}, { range: { from: 20, to: 65 } });
    expect(outside).toEqual([
      ['', '80%'],
      ['65%', ''],
    ]);
    expect((await render({}, { range: undefined })).outside).toEqual([]);
    // The last whole second stands for the end.
    const longer = await render({ duration: 100_500 }, { range: { from: 0, to: 100 } });
    expect(longer.outside).toEqual([
      ['', '100%'],
      ['100%', ''],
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
    const { reading, pointer } = await render({ unit }, { second, isRead: true });
    expect(reading).toBe(text);
    expect(pointer).toBe(`${second.toString()}%`);
  });

  it.each([
    [0, '0%'],
    [25, '-25%'],
    [100, '-100%'],
  ])('keeps the reading between both ends of the strip at second %i', async (second, translate) => {
    const { readingStyle } = await render({}, { second, isRead: true });
    expect(readingStyle?.left).toBe(`${second.toString()}%`);
    expect(readingStyle?.translate).toBe(translate);
  });

  it('marks the exact time, even in the last second', async () => {
    const { pointer } = await render({ duration: 125_000 }, { second: 124.5 });
    expect(pointer).toBe('99.6%');
    // The chosen part of the fight goes on to its end here, but not the visitor.
    const { pointer: last } = await render({ duration: 100_800 }, { second: 100 });
    expect(parseFloat(last ?? '')).toBeCloseTo(99.21, 2);
  });

  it('marks the pull too', async () => {
    const { pointer } = await render({}, { second: 0 });
    expect(pointer).toBe('0%');
  });

  it('only marks the time if the visitor reads another strip', async () => {
    const { reading, pointer } = await render({}, { second: 25 });
    expect(reading).toBeUndefined();
    expect(pointer).toBe('25%');
  });

  it('marks nothing if the visitor reads none', async () => {
    const { reading, pointer } = await render();
    expect(reading).toBeUndefined();
    expect(pointer).toBeUndefined();
  });

  describe('with marks', () => {
    const marks = [0, 12, 40, 90].map((second) => ({
      time: second * 1000,
      from: second * 1000,
      isDone: true,
      text: 'on Frost Warden',
    }));
    const timeline = new MarkTimeline(marks, '', 100_000);

    it('reads the nearest one where it is, and not where the pointer is', async () => {
      const { reading, readingStyle, pointer } = await render(
        {},
        { timeline, second: 34, isRead: true },
      );
      expect(reading).toBe('0:40 on Frost Warden');
      expect(readingStyle?.left).toBe('40%');
      expect(pointer).toBe('34%');
    });

    it('does not move one in the last second to the end', async () => {
      const longer = new MarkTimeline(marks, '', 90_900);
      const inputs = { timeline: longer, second: 90, isRead: true };
      const { readingStyle, pointer } = await render({}, inputs);
      expect(parseFloat(readingStyle?.left ?? '')).toBeCloseTo(99.01, 2);
      expect(parseFloat(pointer ?? '')).toBeCloseTo(99.01, 2);
    });

    it('goes from one to the next with the arrow keys', async () => {
      const { component, press, focused, value } = await render({}, { timeline });
      component.focus(34);
      await press('ArrowRight');
      await press('ArrowRight');
      expect(value()).toBe('1:30 on Frost Warden');
      await press('ArrowLeft');
      await press('ArrowLeft');
      await press('ArrowLeft');
      await press('ArrowLeft');
      expect(focused).toEqual([34, 90, 40, 12, 0]);
    });
  });

  describe('with the keyboard', () => {
    it('is a slider that starts with the chosen part of the fight', async () => {
      const { slider, value, focused } = await render({}, { range: { from: 20, to: 65 } });
      expect([slider.type, slider.max, slider.value]).toEqual(['range', '100', '20']);
      expect(value()).toBe('4 active from 0:20 to 0:30');
      expect(slider.tabIndex).toBe(0);
      slider.focus();
      slider.blur();
      expect(focused).toEqual([20, undefined]);
    });

    it('can start later than the 100 seconds that a slider has by itself', async () => {
      const range = { from: 150, to: 200 };
      const { slider } = await render({ duration: 200_500 }, { range });
      expect([slider.max, slider.value]).toEqual(['200.5', '150']);
    });

    it('goes on at the time that a screen reader sets', async () => {
      const { slider, press, value, focused } = await render();
      slider.value = '61.5';
      slider.dispatchEvent(new Event('input'));
      await press('ArrowRight');
      expect(focused).toEqual([61.5, 75]);
      expect([slider.value, value()]).toEqual(['75', '0 active from 1:15 to 1:40']);
    });

    it.each([
      ['ArrowRight', 25, [30]],
      ['ArrowRight', 10, [20]],
      ['ArrowRight', 80, []],
      ['ArrowLeft', 25, [10]],
      ['ArrowLeft', 100, [60]],
      ['ArrowLeft', 5, []],
    ])('goes to another period with %s at second %i', async (key, second, seconds) => {
      const { component, press, focused } = await render();
      component.focus(second);
      expect(await press(key)).toBe(false);
      expect(focused).toEqual([second, ...seconds]);
    });

    it('goes on from a period that does not start at a round time', async () => {
      const periods = Array.from({ length: 400 }, (_, index) => {
        const from = index * 251;
        return { from, to: from + 251, count: index % 2 };
      });
      const { press, focused } = await render({ periods, duration: 100_400 });
      for (const { from } of periods.slice(1)) {
        await press('ArrowRight');
        expect(focused.at(-1)).toBe(from / 1000);
      }
    });

    it('goes to the strips above and below', async () => {
      const { press, moved, focused } = await render();
      expect([await press('ArrowUp'), await press('ArrowDown')]).toEqual([false, false]);
      expect(moved).toEqual([-1, 1]);
      expect(focused).toEqual([]);
    });

    it('leaves the other keys to the browser', async () => {
      const { press, moved, focused } = await render({}, { range: { from: 20, to: 65 } });
      // This one goes back to the last page.
      expect(await press('ArrowLeft', { altKey: true })).toBe(true);
      expect(await press('Tab')).toBe(true);
      expect([...moved, ...focused]).toEqual([]);
    });

    it('is not always a stop for the Tab key', async () => {
      const { slider } = await render({}, { isTabStop: false });
      expect(slider.tabIndex).toBe(-1);
    });
  });
});
