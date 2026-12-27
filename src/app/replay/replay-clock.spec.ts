import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReplayClock } from './replay-clock';

describe('ReplayClock', () => {
  /** A replay of 10 seconds. */
  function create() {
    const pictures = stubPictures();
    const start = signal(0);
    const duration = signal(10_000);
    const clock = TestBed.runInInjectionContext(() => new ReplayClock(duration, start));
    return {
      ...{ clock, start },
      /** Shows a picture after each of these numbers of milliseconds. */
      show: (...steps: number[]) => {
        TestBed.tick();
        steps.forEach((step) => {
          pictures.showNext(step);
        });
        TestBed.tick();
      },
      countWaiting: pictures.countWaiting,
    };
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('only goes on while it plays', () => {
    const { clock, show, countWaiting } = create();
    show(16);
    expect(clock.time()).toBe(0);
    clock.toggle();
    show(16, 17, 100);
    expect(clock.time()).toBe(133);
    clock.toggle();
    show(16);
    expect(clock.time()).toBe(133);
    expect(clock.isPlaying()).toBe(false);
    expect(countWaiting()).toBe(0);
  });

  it('is as fast as the visitor wants, also when that changes while it plays', () => {
    const { clock, show } = create();
    clock.speed.set(4);
    clock.toggle();
    show(100);
    expect(clock.time()).toBe(400);
    clock.speed.set(0.5);
    show(100);
    expect(clock.time()).toBe(450);
  });

  it('waits while the visitor looks for another time, and then goes on from there', () => {
    const { clock, show } = create();
    clock.toggle();
    show(100);
    clock.isHeld.set(true);
    show(100);
    expect(clock.time()).toBe(100);
    clock.goTo(5000);
    show(100);
    expect(clock.time()).toBe(5000);
    clock.isHeld.set(false);
    show(100);
    expect(clock.time()).toBe(5100);
  });

  it('does not skip what the browser did not show', () => {
    const { clock, show } = create();
    clock.toggle();
    show(250);
    expect(clock.time()).toBe(250);
    show(60_000);
    expect(clock.time()).toBe(500);
  });

  it('stops at the end, and then plays again from the pull', () => {
    const { clock, show, countWaiting } = create();
    clock.goTo(9900);
    clock.toggle();
    show(99);
    expect(clock.isPlaying()).toBe(true);
    show(50);
    expect(clock.time()).toBe(10_000);
    expect(clock.isPlaying()).toBe(false);
    expect(countWaiting()).toBe(0);
    clock.toggle();
    expect(clock.time()).toBe(0);
    show(100);
    expect(clock.time()).toBe(100);
  });

  it('counts what the visitor does, but not what the replay does by itself', () => {
    const { clock, show } = create();
    const counts: number[] = [];
    const act = (action: () => void) => {
      const before = clock.jumps();
      action();
      counts.push(clock.jumps() - before);
    };
    act(() => {
      clock.goTo(5000);
    });
    act(() => {
      clock.toggle();
    });
    act(() => {
      show(100, 100);
    });
    act(() => {
      clock.toggle();
    });
    expect([...counts, clock.time()]).toEqual([1, 1, 0, 0, 5200]);
  });

  it('never leaves the fight', () => {
    const { clock } = create();
    clock.goTo(-5);
    expect(clock.time()).toBe(0);
    clock.goTo(10_001);
    expect(clock.time()).toBe(10_000);
  });

  it('goes to the start each time that this changes', () => {
    const { clock, start } = create();
    start.set(3000);
    expect(clock.time()).toBe(3000);
    clock.goTo(7000);
    expect(clock.time()).toBe(7000);
    start.set(4000);
    expect(clock.time()).toBe(4000);
  });
});

/** Lets a test decide when the browser shows the next picture. */
function stubPictures() {
  let now = 0;
  let lastId = 0;
  const waiting = new Map<number, FrameRequestCallback>();
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    lastId += 1;
    waiting.set(lastId, callback);
    return lastId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    waiting.delete(id);
  });
  return {
    /** Shows a picture, this many milliseconds after the one before. */
    showNext(milliseconds: number): void {
      now += milliseconds;
      const callbacks = [...waiting.values()];
      waiting.clear();
      callbacks.forEach((callback) => {
        callback(now);
      });
    },
    /** How many things wait for the next picture. */
    countWaiting: () => waiting.size,
  };
}
