import { signal } from '@angular/core';
import { StripGroup } from './strip-group';
import type { TimeStrip } from './time-strip';

describe('StripGroup', () => {
  /** Stands in for a strip of the page. */
  function createStrip() {
    const focus = vi.fn<TimeStrip['focus']>();
    return { focus, strip: { focus } as unknown as TimeStrip };
  }

  it('tells where the visitor reads a strip, until the pointer or the focus leaves', () => {
    const group = new StripGroup(signal(['first', 'second']));
    expect(group.place()).toBeUndefined();
    group.focus('second', 12);
    expect(group.place()).toEqual({ id: 'second', second: 12 });
    group.point('first', 30);
    expect(group.place()).toEqual({ id: 'first', second: 30 });
    group.point('first');
    expect(group.place()).toEqual({ id: 'second', second: 12 });
    group.focus('second');
    expect(group.place()).toBeUndefined();
  });

  it('follows the keyboard instead of a pointer that does not move', () => {
    const group = new StripGroup(signal(['first', 'second']));
    group.point('first', 30);
    group.focus('second', 12);
    expect(group.place()).toEqual({ id: 'second', second: 12 });
  });

  it('has a single stop for the Tab key: the last strip that had the focus', () => {
    const ids = signal(['first', 'second']);
    const group = new StripGroup(ids);
    expect(group.tabStop()).toBe('first');
    group.focus('second', 12);
    group.focus('second');
    expect(group.tabStop()).toBe('second');
    ids.set(['first', 'third']);
    expect(group.tabStop()).toBe('first');
    ids.set([]);
    expect(group.tabStop()).toBeUndefined();
  });

  it('goes on to the next strip at the same time, and stops at the last one', () => {
    const group = new StripGroup(signal(['first', 'second']));
    const [first, second] = [createStrip(), createStrip()];
    const strips = [first.strip, second.strip];
    group.focus('first', 12.5);
    group.goOn(strips, first.strip, 1);
    expect(second.focus).toHaveBeenCalledExactlyOnceWith(12.5);
    group.goOn(strips, second.strip, 1);
    group.goOn(strips, first.strip, -1);
    expect(first.focus).not.toHaveBeenCalled();
    group.goOn(strips, second.strip, -1);
    expect(first.focus).toHaveBeenCalledExactlyOnceWith(12.5);
  });
});
