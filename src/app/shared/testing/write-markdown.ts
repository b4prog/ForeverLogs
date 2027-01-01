/** If at least so many IDs follow each other, a list only has the first and the last one. */
const MIN_RANGE = 3;

/** Draws a table. No cell can have a `|` or a line break. */
export function drawTable(titles: readonly string[], rows: readonly (readonly string[])[]): string {
  return [titles, titles.map(() => '---'), ...rows]
    .map((cells) => `| ${cells.join(' | ')} |`)
    .join('\n');
}

/** Makes paragraphs of the parts, and leaves out the empty ones. */
export function joinParts(parts: readonly string[]): string {
  return parts.filter((part) => part !== '').join('\n\n');
}

/** The end of the address with which GitHub jumps to a heading. */
export function toAnchor(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, '')
    .replaceAll(' ', '-');
}

/** Lists IDs in the order of the numbers, as in "901 to 903, 910". */
export function describeIds(ids: readonly number[]): string {
  const ranges: { first: number; last: number }[] = [];
  for (const id of [...ids].sort((one, other) => one - other)) {
    const range = ranges.at(-1);
    if (range?.last === id - 1) {
      range.last = id;
    } else {
      ranges.push({ first: id, last: id });
    }
  }
  const parts = ranges.flatMap(({ first, last }) => {
    const count = last - first + 1;
    return count < MIN_RANGE
      ? Array.from({ length: count }, (_, index) => (first + index).toString())
      : `${first.toString()} to ${last.toString()}`;
  });
  return parts.join(', ');
}
