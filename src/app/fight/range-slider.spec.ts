import { TestBed } from '@angular/core/testing';
import { RangeSlider } from './range-slider';
import type { TimeRange } from './time-range';

describe('RangeSlider', () => {
  /** Renders the slider for a fight of 100 seconds, so that a second is also a percent. */
  async function render(range: TimeRange) {
    const fixture = TestBed.createComponent(RangeSlider);
    fixture.componentRef.setInput('duration', 100_000);
    fixture.componentRef.setInput('range', range);
    const focused: (keyof TimeRange | undefined)[] = [];
    fixture.componentInstance.focused.subscribe((end) => focused.push(end));
    await fixture.whenStable();
    const slider = fixture.nativeElement as HTMLElement;
    const ends = () => [...slider.querySelectorAll('input')];
    return {
      slider,
      focused,
      range: () => fixture.componentInstance.range(),
      ends: () =>
        ends().map((end) => [
          ...[end.getAttribute('aria-label'), end.getAttribute('aria-valuetext')],
          ...[end.min, end.value, end.max],
        ]),
      slide: async (position: number, second: number) => {
        const end = ends()[position];
        if (end) {
          end.valueAsNumber = second;
          end.dispatchEvent(new Event('input'));
        }
        await fixture.whenStable();
      },
      focus: (position: number, type: 'focus' | 'blur') =>
        ends()[position]?.dispatchEvent(new Event(type)),
    };
  }

  it('has an end for the start and one for the end, which never cross', async () => {
    const { slider, ends, slide, range } = await render({ from: 10, to: 80 });
    expect(slider.getAttribute('aria-label')).toBe('Part of the fight');
    expect(ends()).toEqual([
      ['Start', '0:10', '0', '10', '45'],
      ['End', '1:20', '45', '80', '100'],
    ]);
    await slide(0, 40);
    expect(range()).toEqual({ from: 40, to: 80 });
    await slide(1, 50);
    expect(range()).toEqual({ from: 40, to: 50 });
    expect(ends()).toEqual([
      ['Start', '0:40', '0', '40', '45'],
      ['End', '0:50', '45', '50', '100'],
    ]);
  });

  it('tells which end has the focus', async () => {
    const { focus, focused } = await render({ from: 10, to: 80 });
    focus(1, 'focus');
    focus(1, 'blur');
    expect(focused).toEqual(['to', undefined]);
  });
});
