import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PageAddress } from './page-address';
import { SavedRange } from './saved-range';

describe('SavedRange', () => {
  @Component({ providers: [PageAddress], template: '' })
  class Page {
    readonly duration = signal(60_500);
    readonly saved = new SavedRange(this.duration);
  }

  async function render(query = '') {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '', component: Page }])] });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl(`/${query}`, Page);
    return {
      page,
      saved: page.saved,
      address: () => TestBed.inject(Router).url,
      /** Changes the range and waits for so many milliseconds. */
      change: async (from: number, to: number, wait: number) => {
        page.saved.range.set({ from, to });
        TestBed.tick();
        await vi.advanceTimersByTimeAsync(wait);
      },
    };
  }

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the range of the address, or takes the whole fight', async () => {
    const { saved } = await render('?from=5&to=40');
    expect(saved.range()).toEqual({ from: 5, to: 40 });
    TestBed.resetTestingModule();
    const { saved: whole } = await render('?from=40&to=5');
    expect(whole.range()).toEqual({ from: 0, to: 60 });
    expect(whole.choices()).toEqual({ from: null, to: null });
  });

  it('only changes the address once the range stays the same for a while', async () => {
    const { change, address, saved } = await render('?from=5');
    await change(10, 40, 200);
    await change(20, 40, 200);
    expect(address()).toBe('/?from=5');
    // What belongs into the address is there before that.
    expect(saved.choices()).toEqual({ from: 20, to: 40 });
    await vi.advanceTimersByTimeAsync(200);
    expect(address()).toBe('/?from=20&to=40');
  });

  it('forgets a range that the address does not have yet', async () => {
    const { change, address, saved } = await render('?from=5');
    await change(10, 40, 100);
    saved.forget();
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(500);
    expect(saved.range()).toEqual({ from: 5, to: 60 });
    expect(address()).toBe('/?from=5');
  });
});
