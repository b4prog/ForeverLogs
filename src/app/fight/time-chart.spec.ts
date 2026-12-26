import { TestBed } from '@angular/core/testing';
import { type ChartDeath, type ChartLine, TimeChart } from './time-chart';
import type { TimeRange } from './time-range';

describe('TimeChart', () => {
  /** Renders a fight of 100 seconds, so that a second is also a percent of the chart. */
  async function render(
    range: TimeRange = { from: 0, to: 100 },
    lines: ChartLine[] = [{ id: '', values: [100, 400, 300, 200] }],
    deaths: ChartDeath[] = [],
  ) {
    const fixture = TestBed.createComponent(TimeChart);
    fixture.componentRef.setInput('label', 'Damage per second');
    fixture.componentRef.setInput('lines', lines);
    fixture.componentRef.setInput('duration', 100_000);
    fixture.componentRef.setInput('range', range);
    fixture.componentRef.setInput('deaths', deaths);
    await fixture.whenStable();
    const chart = fixture.nativeElement as HTMLElement;
    const find = (selector: string) => {
      const element = chart.querySelector<HTMLElement>(selector);
      if (!element) {
        throw new Error(`The chart does not have ${selector}`);
      }
      return element;
    };
    const text = (selector: string) =>
      chart.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim();
    // jsdom does not have a layout, and does not know the pointers of the events below.
    const plot = find('.plot');
    plot.getBoundingClientRect = () => new DOMRect(50, 0, 1000, 200);
    const capture = vi.fn();
    plot.setPointerCapture = capture;
    return {
      find,
      capture,
      range: () => fixture.componentInstance.range(),
      summary: () => plot.getAttribute('aria-label'),
      reading: () => text('.plot p'),
      /** The name of each compared player, with the value under the pointer. */
      legend: () =>
        [...chart.querySelectorAll('li')].map(({ textContent }) =>
          textContent.replace(/\s+/g, ' ').trim(),
        ),
      styles: (selector: string) =>
        [...chart.querySelectorAll<HTMLElement>(selector)].map(({ style }) => style),
      caption: () => text('figcaption span'),
      /** The name of each end of the slider, where it is, and how far it can go. */
      slider: () =>
        [...chart.querySelectorAll('input')].map((end) => [
          end.getAttribute('aria-label'),
          end.getAttribute('aria-valuetext'),
          end.min,
          end.max,
        ]),
      slide: async (name: string, second: number) => {
        const end = find(`[aria-label=${name}]`) as HTMLInputElement;
        end.valueAsNumber = second;
        end.dispatchEvent(new Event('input'));
        await fixture.whenStable();
      },
      act: async (action: () => void) => {
        action();
        await fixture.whenStable();
      },
      /** Sends an event of a mouse that is at a second of the fight, with its button down. */
      point: async (type: string, second: number, init: PointerEventInit = {}) => {
        const mouse = { pointerId: 1, pointerType: 'mouse', buttons: 1, bubbles: true };
        const clientX = 50 + second * 10;
        plot.dispatchEvent(new PointerEvent(type, { ...mouse, clientX, ...init }));
        await fixture.whenStable();
      },
    };
  }

  const finger = { pointerType: 'touch', pointerId: 2 };

  it('tells the highest value to those who do not see the chart', async () => {
    const { summary } = await render();
    expect(summary()).toBe('Damage per second: highest at 0:37, with 400');
  });

  it('draws a line through each value, from the start of the fight to its end', async () => {
    const { find } = await render();
    expect(find('.line').getAttribute('d')).toMatch(
      /^M0,75\.00L12\.50,75\.00C.+ 37\.50,0\.00C.+ 62\.50,25\.00C.+ 87\.50,50\.00H100$/,
    );
  });

  it('reads the value under the pointer', async () => {
    const { point, reading } = await render();
    await point('pointermove', 60, { buttons: 0 });
    expect(reading()).toBe('300 at 1:02');
    await point('pointerleave', 60, { buttons: 0 });
    expect(reading()).toBeUndefined();
  });

  it('marks each death, and names who died at the pointer', async () => {
    const deaths = [
      { time: 55_000, name: 'Ilvara' },
      { time: 60_000, name: 'Morthan' },
      { time: 100_000, name: 'Ilvara' },
    ];
    const { find, point, reading, styles, summary } = await render(undefined, undefined, deaths);
    expect(find('small').textContent.trim()).toBe('3 deaths');
    expect(styles('.death').map(({ left }) => left)).toEqual(['55%', '60%', '100%']);
    expect(summary()).toBe(
      'Damage per second: highest at 0:37, with 400. Deaths: Ilvara at 0:55, Morthan at 1:00, Ilvara at 1:40',
    );
    await point('pointermove', 60, { buttons: 0 });
    expect(reading()).toBe('300 at 1:02 · Ilvara and Morthan died');
    await point('pointermove', 99, { buttons: 0 });
    expect(reading()).toBe('200 at 1:27 · Ilvara died');
    await point('pointermove', 10, { buttons: 0 });
    expect(reading()).toBe('100 at 0:12');
  });

  it.each([
    [3, 'A, B and C died'],
    [5, 'A, B, C and 2 more died'],
  ])('names up to three of %i who died at once', async (count, text) => {
    const deaths = ['A', 'B', 'C', 'D', 'E']
      .slice(0, count)
      .map((name) => ({ time: 60_000, name }));
    const { point, reading } = await render(undefined, undefined, deaths);
    await point('pointermove', 60, { buttons: 0 });
    expect(reading()).toBe(`300 at 1:02 · ${text}`);
  });

  it('does not list more deaths than anybody would listen to', async () => {
    const deaths = Array.from({ length: 12 }, () => ({ time: 1000, name: 'Ilvara' }));
    const { summary } = await render(undefined, undefined, deaths);
    expect(summary()?.match(/Ilvara/g)).toHaveLength(10);
    expect(summary()).toMatch(/ and 2 more$/);
  });

  it('does not mention deaths if nobody died', async () => {
    const { styles, summary } = await render();
    expect(styles('small, .death')).toEqual([]);
    expect(summary()).not.toContain('Deaths');
  });

  describe('with several players', () => {
    const lines = [
      { id: 'a', name: 'Ilvara', color: 'red', values: [100, 400, 300, 200] },
      { id: 'b', name: 'Morthan', color: 'blue', values: [0, 100, 1600, 0] },
    ];

    it('draws a line for each, in its own color', async () => {
      const { find, styles } = await render(undefined, lines);
      expect(find('.drawing .line').getAttribute('d')).toMatch(/^M0,95\.00L/);
      expect(styles('.drawing .line').map(({ stroke }) => stroke)).toEqual(['red', 'blue']);
      expect(styles('.key').map(({ background }) => background)).toEqual(['red', 'blue']);
      expect(styles('.area')).toEqual([]);
    });

    it('highlights the line whose name the visitor points at or presses', async () => {
      const { act, find } = await render(undefined, lines);
      const [first, second] = find('ul').querySelectorAll('button');
      const faded = () =>
        [...find('.drawing').querySelectorAll('.line')].map(({ classList }) =>
          classList.contains('faded'),
        );
      const point = (type: string, pointerType = 'mouse') =>
        act(() => first?.dispatchEvent(new PointerEvent(type, { pointerType })));
      await point('pointerenter', 'touch');
      expect(faded()).toEqual([false, false]);
      await point('pointerenter');
      expect(faded()).toEqual([false, true]);
      await point('pointerleave');
      expect(faded()).toEqual([false, false]);
      await act(() => second?.click());
      expect(faded()).toEqual([true, false]);
      expect(second?.getAttribute('aria-pressed')).toBe('true');
      await act(() => second?.click());
      expect(faded()).toEqual([false, false]);
    });

    it('reads the value of each under the pointer', async () => {
      const { point, reading, legend, styles } = await render(undefined, lines);
      expect(legend()).toEqual(['Ilvara', 'Morthan']);
      await point('pointermove', 60, { buttons: 0 });
      expect(reading()).toBe('at 1:02');
      expect(legend()).toEqual(['Ilvara 300', 'Morthan 1,600']);
      expect(styles('.dot').map(({ top }) => top)).toEqual(['85%', '20%']);
    });

    it('tells the highest value of each to those who do not see the chart', async () => {
      const { summary } = await render(undefined, lines);
      expect(summary()).toBe(
        'Damage per second: Ilvara highest at 0:37, with 400; Morthan highest at 1:02, with 1,600',
      );
    });
  });

  it('keeps what a finger pointed at after it went up', async () => {
    const { point, reading } = await render();
    await point('pointerdown', 10, finger);
    await point('pointerleave', 10, { ...finger, buttons: 0 });
    expect(reading()).toBe('100 at 0:12');
  });

  it('chooses the part of the fight that the pointer drags over', async () => {
    const { point, range, caption, capture } = await render();
    await point('pointerdown', 70);
    await point('pointermove', 50);
    await point('pointermove', 30);
    expect(range()).toEqual({ from: 30, to: 70 });
    expect(caption()).toBe('0:30 to 1:10 Show whole fight');
    // Out of the chart, which still gets the events of the pointer.
    expect(capture).toHaveBeenCalledWith(1);
    await point('pointermove', 130);
    expect(range()).toEqual({ from: 70, to: 100 });
  });

  it('goes on with the drag of a finger while the mouse leaves the chart', async () => {
    const { point, range } = await render();
    await point('pointerdown', 30, finger);
    await point('pointerleave', 5, { buttons: 0 });
    await point('pointermove', 60, finger);
    expect(range()).toEqual({ from: 30, to: 60 });
  });

  it.each([
    ['only clicks', [['pointermove', 30.4]]],
    ['is no longer down', [['pointermove', 60, { buttons: 0 }]]],
    [
      'left the chart in between',
      [
        ['pointerleave', 30],
        ['pointermove', 60],
      ],
    ],
    ['is another one', [['pointermove', 60, finger]]],
    ['only has its right button down', [['pointermove', 60, { buttons: 2 }]]],
    [
      'went up in between, and has both buttons down now',
      [
        ['pointermove', 30, { buttons: 0 }],
        ['pointermove', 60, { buttons: 3 }],
      ],
    ],
  ] as [string, [string, number, PointerEventInit?][]][])(
    'does not choose a part when the pointer %s',
    async (_, events) => {
      const { point, range } = await render({ from: 10, to: 90 });
      await point('pointerdown', 30);
      for (const event of events) {
        await point(...event);
      }
      expect(range()).toEqual({ from: 10, to: 90 });
    },
  );

  it('does not drag with the right button, not even after a click', async () => {
    const { point, range, capture } = await render({ from: 10, to: 90 });
    await point('pointerdown', 20);
    await point('pointerdown', 30, { button: 2, buttons: 2 });
    await point('pointermove', 60, { buttons: 2 });
    expect(range()).toEqual({ from: 10, to: 90 });
    expect(capture).toHaveBeenCalledOnce();
  });

  it('does not select text when a drag starts on the chart', async () => {
    const { find } = await render();
    const event = new Event('selectstart', { bubbles: true, cancelable: true });
    find('.tick span').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('chooses the part with a slider, whose ends never cross', async () => {
    const { slide, slider, range } = await render({ from: 20, to: 61 });
    expect(slider()).toEqual([
      ['Start', '0:20', '0', '40'],
      ['End', '1:01', '41', '100'],
    ]);
    await slide('Start', 40);
    await slide('End', 80);
    expect(range()).toEqual({ from: 40, to: 80 });
    expect(slider()).toEqual([
      ['Start', '0:40', '0', '60'],
      ['End', '1:20', '60', '100'],
    ]);
  });

  it('reads the value at the end of the slider that has the focus', async () => {
    const { act, find, point, slide, reading } = await render({ from: 20, to: 60 });
    const start = find('[aria-label=Start]');
    await act(() => {
      start.focus();
    });
    expect(reading()).toBe('100 at 0:12');
    await slide('Start', 30);
    expect(reading()).toBe('400 at 0:37');
    // The pointer can still read another one.
    await point('pointermove', 90, { buttons: 0 });
    expect(reading()).toBe('200 at 1:27');
    await point('pointerleave', 90, { buttons: 0 });
    expect(reading()).toBe('400 at 0:37');
    await act(() => {
      start.blur();
    });
    expect(reading()).toBeUndefined();
  });

  it('forgets what a finger pointed at once the visitor uses the slider', async () => {
    const { act, find, point, slide, reading } = await render({ from: 20, to: 60 });
    const touch = async () => {
      await point('pointerdown', 90, finger);
      await point('pointerleave', 90, { ...finger, buttons: 0 });
      expect(reading()).toBe('200 at 1:27');
    };
    await touch();
    // Not every browser gives the slider the focus when a finger moves it.
    await slide('Start', 30);
    expect(reading()).toBeUndefined();
    await touch();
    await act(() => {
      find('[aria-label=Start]').focus();
    });
    expect(reading()).toBe('400 at 0:37');
  });

  it('goes back to the whole fight and keeps the focus in the chart', async () => {
    const { act, find, range, caption } = await render({ from: 10, to: 90 });
    const button = find('button');
    await act(() => {
      button.focus();
      button.click();
    });
    expect(range()).toEqual({ from: 0, to: 100 });
    expect(caption()).toBe('Drag to choose a part of the fight');
    expect(document.activeElement).toBe(find('figure'));
  });
});
