import { DragRange } from './drag-range';

describe('DragRange', () => {
  const DURATION = 60_000;
  const chart = document.createElement('div');

  function pointer(clientX: number, changes: Partial<PointerEvent> = {}): PointerEvent {
    return { button: 0, buttons: 1, pointerId: 1, clientX, ...changes } as PointerEvent;
  }

  /** Presses the pointer at 10 seconds, which are at 100 pixels. */
  function press(changes: Partial<PointerEvent> = {}): DragRange {
    const drag = new DragRange();
    drag.press(pointer(100, changes), 10_000, chart);
    return drag;
  }

  const capture = vi.fn<(pointerId: number) => void>();

  beforeEach(() => {
    capture.mockClear();
    chart.setPointerCapture = capture;
  });

  it('chooses the seconds that the pointer went over, in both directions', () => {
    const drag = press();
    drag.move(pointer(200), 20_400);
    expect(drag.drag()).toEqual({ from: 10_000, to: 20_400 });
    drag.move(pointer(50), 5200);
    expect(drag.drag()).toEqual({ from: 5200, to: 10_000 });
    expect(drag.release(DURATION)).toEqual({ from: 5, to: 10 });
    expect(drag.drag()).toBeUndefined();
  });

  it('only is a click if the pointer hardly moves', () => {
    const drag = press();
    drag.move(pointer(104), 10_400);
    expect(drag.drag()).toBeUndefined();
    expect(drag.release(DURATION)).toBeUndefined();
  });

  it('keeps the pointer outside of the chart', () => {
    press();
    expect(capture).toHaveBeenCalledWith(1);
  });

  it.each([
    ['another button', press, { button: 2 }],
    ['nothing at all', () => new DragRange(), {}],
  ])('does not start with %s', (_, start, changes) => {
    const drag = start(changes);
    drag.move(pointer(200), 20_000);
    expect(drag.release(DURATION)).toBeUndefined();
  });

  it('ignores a second finger', () => {
    const drag = press();
    drag.move(pointer(200, { pointerId: 2 }), 20_000);
    expect(drag.drag()).toBeUndefined();
  });

  it('ends without a choice if the button went up elsewhere', () => {
    const drag = press();
    drag.move(pointer(200), 20_000);
    drag.move(pointer(250, { buttons: 0 }), 25_000);
    expect(drag.drag()).toBeUndefined();
    expect(drag.release(DURATION)).toBeUndefined();
  });
});
