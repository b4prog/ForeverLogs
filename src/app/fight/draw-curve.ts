interface Point {
  x: number;
  y: number;
}

/**
 * Draws a line without corners through these points, as a part of an SVG path. It still tells the truth: it
 * goes through each point, and between two of them it is never above or below both. So it has no peak that
 * is not in the numbers. From left to right, all points have the same distance.
 */
export function drawCurve(points: readonly Point[]): string {
  const rises = points.map(({ y }, index) => (points[index + 1]?.y ?? y) - y);
  const slopes = rises.map((rise, index) => findSlope(rises[index - 1] ?? 0, rise));
  return points
    .map(({ x, y }, index) => {
      const last = points[index - 1];
      if (!last) {
        return `L${write(x, y)}`;
      }
      const third = (x - last.x) / 3;
      const start = write(last.x + third, last.y + (slopes[index - 1] ?? 0) / 3);
      const end = write(x - third, y - (slopes[index] ?? 0) / 3);
      return `C${start} ${end} ${write(x, y)}`;
    })
    .join('');
}

/**
 * How much the line rises at a point, from how much it rises before and after it. That is the harmonic mean
 * of both, which is close to the smaller one. The line is flat on a peak, in a dip and at both ends.
 */
function findSlope(before: number, after: number): number {
  return before * after > 0 ? (2 * before * after) / (before + after) : 0;
}

function write(x: number, y: number): string {
  return `${x.toFixed(2)},${y.toFixed(2)}`;
}
