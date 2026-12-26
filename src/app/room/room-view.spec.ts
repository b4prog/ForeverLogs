import { TestBed } from '@angular/core/testing';
import { RoomView } from './room-view';

/** The tests of the built site check where the drawing goes, because jsdom does not have a layout. */
describe('RoomView', () => {
  async function render(zoom = 1) {
    const fixture = TestBed.createComponent(RoomView);
    fixture.componentRef.setInput('zoom', zoom);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const view = host.querySelector<HTMLElement>('.view') ?? host;
    view.setPointerCapture = vi.fn();
    return {
      view,
      zoom: () => fixture.componentInstance.zoom(),
      /** What each button says, and whether it does something. */
      buttons: () =>
        [...host.querySelectorAll('button')].map((button) => [
          button.textContent.trim(),
          button.getAttribute('aria-disabled') !== 'true',
        ]),
      click: async (position: number) => {
        host.querySelectorAll('button')[position]?.click();
        await fixture.whenStable();
      },
      /** Tells whether the page still scrolls. */
      turn: async (event: WheelEventInit) => {
        const wheel = new WheelEvent('wheel', { cancelable: true, ...event });
        view.dispatchEvent(wheel);
        await fixture.whenStable();
        return !wheel.defaultPrevented;
      },
      send: (type: string, clientX: number, clientY: number, init: PointerEventInit = {}) =>
        view.dispatchEvent(
          new PointerEvent(type, { clientX, clientY, buttons: 1, pointerType: 'mouse', ...init }),
        ),
    };
  }

  it('starts with the whole room, which is nothing to scroll', async () => {
    const { view, buttons } = await render();
    expect(buttons()).toEqual([
      ['Zoom out', false],
      ['100% zoom, show the whole room', false],
      ['Zoom in', true],
    ]);
    expect(view.hasAttribute('tabindex')).toBe(false);
    expect(view.hasAttribute('role')).toBe(false);
  });

  it('zooms in and out in steps, and goes back to the whole room', async () => {
    const { zoom, click, view } = await render();
    const zooms: number[] = [];
    for (const button of [2, 2, 2, 0, 1, 0]) {
      await click(button);
      zooms.push(zoom());
    }
    expect(zooms).toEqual([1.5, 2, 3, 2, 1, 1]);
    await click(2);
    // The keyboard can scroll it now.
    expect(view.tabIndex).toBe(0);
    expect(view.getAttribute('aria-label')).toBe('Part of the room');
  });

  it('does not zoom in without an end', async () => {
    const { zoom, click, buttons } = await render(6);
    await click(2);
    await click(2);
    expect(zoom()).toBe(8);
    expect(buttons()[2]).toEqual(['Zoom in', false]);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }])('zooms with the wheel and %o', async (key) => {
    const { zoom, turn } = await render(2);
    expect(await turn({ ...key, deltaY: -10 })).toBe(false);
    expect(zoom()).toBeCloseTo(2.21);
    await turn({ ...key, deltaY: 10 });
    expect(zoom()).toBeCloseTo(2);
    // A wheel turns by much more than fingers do.
    await turn({ ...key, deltaY: -120 });
    expect(zoom()).toBeCloseTo(2.57);
    await turn({ ...key, deltaY: 1, deltaMode: WheelEvent.DOM_DELTA_LINE });
    expect(zoom()).toBeCloseTo(2.19);
  });

  it('lets the wheel scroll the page without a key', async () => {
    const { zoom, turn } = await render(2);
    expect(await turn({ deltaY: -10 })).toBe(true);
    expect(zoom()).toBe(2);
  });

  it('follows the mouse that drags the drawing', async () => {
    const { view, send } = await render(2);
    [view.scrollLeft, view.scrollTop] = [100, 100];
    send('pointermove', 50, 50);
    send('pointerdown', 50, 50);
    send('pointermove', 40, 45);
    send('pointermove', 20, 60);
    expect([view.scrollLeft, view.scrollTop]).toEqual([130, 90]);
    send('pointerup', 20, 60);
    send('pointermove', 0, 0);
    expect([view.scrollLeft, view.scrollTop]).toEqual([130, 90]);
  });

  it('does not follow a mouse whose button went up outside of the view', async () => {
    const { view, send } = await render(2);
    send('pointerdown', 50, 50);
    send('pointermove', 20, 20, { buttons: 0 });
    send('pointermove', 10, 10);
    expect([view.scrollLeft, view.scrollTop]).toEqual([0, 0]);
  });

  it('does not follow another pointer than the one that holds the drawing', async () => {
    const { view, send } = await render(2);
    send('pointerdown', 50, 50, { pointerId: 1 });
    send('pointermove', 20, 20, { pointerId: 2 });
    expect([view.scrollLeft, view.scrollTop]).toEqual([0, 0]);
    send('pointermove', 40, 45, { pointerId: 1 });
    expect([view.scrollLeft, view.scrollTop]).toEqual([10, 5]);
  });

  it.each([
    ['a finger, which scrolls by itself', 2, 'touch'],
    ['the whole room', 1, 'mouse'],
  ])('does not drag %s', async (_, zoom, pointerType) => {
    const { view, send } = await render(zoom);
    send('pointerdown', 50, 50, { pointerType });
    send('pointermove', 20, 20, { pointerType });
    expect([view.scrollLeft, view.scrollTop]).toEqual([0, 0]);
  });
});
