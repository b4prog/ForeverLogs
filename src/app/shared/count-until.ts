/**
 * Counts the items up to a time, with those at that time. The items have to be in the order of time. This
 * only looks at a few of them, because a replay does it for every unit in each picture.
 */
export function countUntil<T>(
  items: readonly T[],
  time: number,
  readTime: (item: T) => number,
): number {
  let [low, high] = [0, items.length];
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const item = items[middle];
    if (item !== undefined && readTime(item) <= time) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}
