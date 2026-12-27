import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReplayClock } from './replay-clock';
import { ReplayControls } from './replay-controls';

describe('ReplayControls', () => {
  /** Controls a replay of 80 seconds that is at 0:20. */
  async function render(inputs: Record<string, unknown> = {}, duration = 80_000) {
    const clock = TestBed.runInInjectionContext(
      () => new ReplayClock(signal(duration), signal(duration / 4)),
    );
    const fixture = TestBed.createComponent(ReplayControls);
    const options = { hasAllNames: false, canHaveMechanics: true, hasMechanics: true };
    Object.entries({ clock, deaths: [], phases: [], ...options, ...inputs }).forEach(
      ([name, value]) => {
        fixture.componentRef.setInput(name, value);
      },
    );
    await fixture.whenStable();
    const controls = fixture.nativeElement as HTMLElement;
    const find = (selector: string) => {
      const element = controls.querySelector<HTMLElement>(selector);
      if (!element) {
        throw new Error(`The controls do not have ${selector}`);
      }
      return element;
    };
    const slider = find('[type=range]') as HTMLInputElement;
    const radios = [...controls.querySelectorAll<HTMLInputElement>('[type=radio]')];
    const findOption = (name: string) =>
      [...controls.querySelectorAll('label')]
        .find(({ textContent }) => textContent.trim() === name)
        ?.querySelector('input');
    const act = async (action: () => void) => {
      action();
      await fixture.whenStable();
    };
    return {
      ...{ clock, slider, act },
      button: () => find('button').textContent.trim(),
      /** The sign for a pause has two bars, and the one to play a single triangle. */
      partsOfSign: () => find('button path').getAttribute('d')?.match(/M/g)?.length,
      time: () => find('.time').textContent,
      spokenTime: () => slider.getAttribute('aria-valuetext'),
      done: () => find('.done').style.width,
      deaths: [...controls.querySelectorAll<HTMLElement>('app-unit-sign')].map(
        ({ style }) => style.left,
      ),
      phases: [...controls.querySelectorAll<HTMLElement>('.phase')].map(({ style }) => [
        style.left,
        style.right,
      ]),
      /** The name below the time, if there is one. */
      currentPhase: () =>
        [...controls.querySelectorAll('.names .current')].map((name) => name.textContent),
      speeds: () => radios.map(({ checked, labels }) => [labels?.[0]?.textContent.trim(), checked]),
      hasAllNames: () => fixture.componentInstance.hasAllNames(),
      hasMechanics: () => fixture.componentInstance.hasMechanics(),
      /** Whether the checkbox with this name is on. Missing if it is not there. */
      hasTick: (name: string) => findOption(name)?.checked,
      toggle: () =>
        act(() => {
          find('button').click();
        }),
      check: (name: string) =>
        act(() => {
          findOption(name)?.click();
        }),
      chooseSpeed: (position: number) =>
        act(() => {
          radios[position]?.click();
        }),
      slideTo: (time: number) =>
        act(() => {
          slider.valueAsNumber = time;
          slider.dispatchEvent(new Event('input'));
        }),
      hold: (pointerId: number, button = 0) =>
        slider.dispatchEvent(new PointerEvent('pointerdown', { pointerId, button })),
      /** A pointer goes up somewhere else on the page. */
      release: (pointerId: number, type = 'pointerup') =>
        document.body.dispatchEvent(new PointerEvent(type, { pointerId, bubbles: true })),
      /** Presses a key on the slider. Tells whether the browser still does what it does with that key. */
      press: async (key: string) => {
        const event = new KeyboardEvent('keydown', { key, cancelable: true });
        await act(() => slider.dispatchEvent(event));
        return !event.defaultPrevented;
      },
    };
  }

  it('plays and pauses the replay', async () => {
    const { button, partsOfSign, toggle, clock } = await render();
    expect([button(), partsOfSign(), clock.isPlaying()]).toEqual(['Play', 1, false]);
    await toggle();
    expect([button(), partsOfSign(), clock.isPlaying()]).toEqual(['Pause', 2, true]);
    await toggle();
    expect([button(), partsOfSign(), clock.isPlaying()]).toEqual(['Play', 1, false]);
  });

  it('shows the time, and when players died', async () => {
    const { time, spokenTime, slider, done, deaths } = await render({
      deaths: [8000, 60_000],
    });
    expect(time()).toBe('0:20 / 1:20');
    expect(spokenTime()).toBe('0:20 of 1:20');
    expect(slider.max).toBe('80000');
    expect(slider.valueAsNumber).toBe(20_000);
    expect(done()).toBe('25%');
    expect(deaths).toEqual(['10%', '75%']);
  });

  it('shows the phases of the fight, and tells which one goes on', async () => {
    const { phases, currentPhase, spokenTime, slideTo } = await render({
      phases: [
        { name: 'Moon', from: 0, to: 20_000 },
        { name: 'Shadow', from: 20_000, to: 60_000 },
        { name: 'Moon', from: 60_000, to: 80_000 },
      ],
    });
    expect(phases).toEqual([
      ['0%', '75%'],
      ['25%', '25%'],
      ['75%', '0%'],
    ]);
    expect([currentPhase(), spokenTime()]).toEqual([['Shadow'], '0:20 of 1:20, Shadow']);
    await slideTo(19_999);
    expect([currentPhase(), spokenTime()]).toEqual([['Moon'], '0:19 of 1:20, Moon']);
    await slideTo(80_000);
    expect([currentPhase(), spokenTime()]).toEqual([['Moon'], '1:20 of 1:20, Moon']);
  });

  it('has no name of a phase before the first one starts', async () => {
    const { phases, currentPhase, spokenTime } = await render({
      phases: [{ name: 'Moon', from: 40_000, to: 80_000 }],
    });
    expect(phases).toEqual([['50%', '0%']]);
    expect([currentPhase(), spokenTime()]).toEqual([[], '0:20 of 1:20']);
  });

  it('can control a fight that ended right at the pull', async () => {
    const { time, done, deaths } = await render({ deaths: [0] }, 0);
    expect([time(), done(), ...deaths]).toEqual(['0:00 / 0:00', '0%', '0%']);
  });

  it('goes to another time', async () => {
    const { clock, slideTo, time, done } = await render();
    await slideTo(40_500.5);
    expect(clock.time()).toBe(40_500.5);
    expect(time()).toBe('0:40 / 1:20');
    expect(done()).toMatch(/^50\.6/);
  });

  it('goes on or back by a second with the arrow keys, and leaves other keys to the browser', async () => {
    const { clock, press } = await render();
    expect(await press('ArrowRight')).toBe(false);
    expect(await press('ArrowUp')).toBe(false);
    expect(clock.time()).toBe(22_000);
    expect(await press('ArrowLeft')).toBe(false);
    expect(await press('ArrowDown')).toBe(false);
    expect(await press('ArrowDown')).toBe(false);
    expect(clock.time()).toBe(19_000);
    expect(await press('PageUp')).toBe(true);
    expect(clock.time()).toBe(19_000);
  });

  it.each(['pointerup', 'pointercancel'])(
    'waits while the visitor holds the slider, until a %s anywhere',
    async (type) => {
      const { clock, hold, release } = await render();
      hold(1, 2);
      expect(clock.isHeld()).toBe(false);
      hold(1);
      expect(clock.isHeld()).toBe(true);
      release(1, type);
      expect(clock.isHeld()).toBe(false);
    },
  );

  it('waits for the finger that holds the slider, and not for others', async () => {
    const { clock, hold, release } = await render();
    hold(3);
    release(4);
    expect(clock.isHeld()).toBe(true);
    hold(5);
    release(5);
    expect(clock.isHeld()).toBe(true);
    release(3);
    expect(clock.isHeld()).toBe(false);
    hold(6);
    expect(clock.isHeld()).toBe(true);
  });

  it('changes the speed', async () => {
    const { clock, speeds, chooseSpeed } = await render();
    expect(speeds()).toEqual([
      ['0.5×', false],
      ['1×', true],
      ['2×', false],
      ['4×', false],
    ]);
    await chooseSpeed(3);
    expect(clock.speed()).toBe(4);
    expect(speeds().map(([, isChecked]) => isChecked)).toEqual([false, false, false, true]);
  });

  it('shows or hides all names', async () => {
    const { hasAllNames, hasTick, check } = await render({ hasAllNames: true });
    expect(hasTick('All names')).toBe(true);
    await check('All names');
    expect([hasTick('All names'), hasAllNames()]).toEqual([false, false]);
    await check('All names');
    expect([hasTick('All names'), hasAllNames()]).toEqual([true, true]);
  });

  it('shows or hides the mechanics of the boss, and leaves the names as they are', async () => {
    const { hasMechanics, hasAllNames, hasTick, check } = await render();
    expect(hasTick('Show mechanics')).toBe(true);
    await check('Show mechanics');
    expect([hasTick('Show mechanics'), hasMechanics(), hasAllNames()]).toEqual([
      ...[false, false, false],
    ]);
    await check('Show mechanics');
    expect([hasTick('Show mechanics'), hasMechanics(), hasAllNames()]).toEqual([
      ...[true, true, false],
    ]);
  });

  it('has no tick if the mechanics are already hidden when it appears', async () => {
    const { hasTick } = await render({ hasMechanics: false });
    expect(hasTick('Show mechanics')).toBe(false);
  });

  it('does not offer mechanics if the drawing has none', async () => {
    const { hasTick } = await render({ canHaveMechanics: false });
    expect(hasTick('Show mechanics')).toBeUndefined();
    expect(hasTick('All names')).toBe(false);
  });
});
