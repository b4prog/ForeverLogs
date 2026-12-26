/**
 * Runs before each file of unit tests. jsdom has no layout, so nothing in it ever gets another size. This is
 * no stub of Vitest, for the same reason as in `block-network.ts`.
 */
globalThis.ResizeObserver = class {
  readonly observe = vi.fn();
  readonly unobserve = vi.fn();
  readonly disconnect = vi.fn();
};
