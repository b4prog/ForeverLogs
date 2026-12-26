/** Runs before each file of unit tests. jsdom has no layout, so nothing in it ever gets another size. */
vi.stubGlobal(
  'ResizeObserver',
  class {
    readonly observe = vi.fn();
    readonly disconnect = vi.fn();
  },
);
