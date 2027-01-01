/** In percent of the width of the timeline. No name of a mark needs more, except in a very narrow window. */
const NAME_WIDTH = 20;

/** Where the name of a mark is. */
export interface NamePlace {
  /** Whether it ends at the line of the mark, instead of starting there. */
  isBefore: boolean;
  /** Counted from the top, starting with 0. */
  row: number;
}

/**
 * Finds a place for the name of each mark, so that none is on top of another one or outside of the timeline. The name of
 * a death is before its line and the one of a return after it, unless it would not fit there. The places of the marks
 * are in percent of the width.
 */
export function placeNames(
  marks: readonly { place: number; isDeath: boolean }[],
): readonly NamePlace[] {
  const names = marks
    .map(({ place, isDeath }, index) => {
      const isBefore = place >= NAME_WIDTH && (isDeath || place > 100 - NAME_WIDTH);
      return { index, isBefore, start: isBefore ? place - NAME_WIDTH : place };
    })
    .sort((one, other) => one.start - other.start);
  /** Where the last name of each row ends. */
  const ends: number[] = [];
  const places: NamePlace[] = [];
  for (const { index, isBefore, start } of names) {
    const free = ends.findIndex((end) => end <= start);
    const row = free < 0 ? ends.length : free;
    ends[row] = start + NAME_WIDTH;
    places[index] = { isBefore, row };
  }
  return places;
}
