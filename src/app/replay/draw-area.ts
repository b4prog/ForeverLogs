import type { Place } from '../combat-log/log-event';
import type { Circle, Cone, MechanicArea } from '../mechanics/mechanic';
import { assertNever } from '../shared/assert-never';

/** An area as the path data of an SVG, in yards. Its middle is at 0 0, and a cone points to the north. */
export interface AreaShape {
  outline: string;
  /**
   * Lines that fill it, or plus signs if it helps. An SVG pattern needs a `url(#…)`, which not every browser finds on a
   * page with a `<base>`.
   */
  hatching: string;
}

/** In yards. How far the lines in a circle are from each other. */
const GAP = 1.75;

/** In degrees, as `GAP` for the lines in a cone. They all go away from its tip. */
const TURN = 6;

/** In yards, as `GAP` for the plus signs in a circle that helps. */
const PLUS_GAP = 3;

/** In yards. How far a plus sign goes from its middle to each side. */
const PLUS_SIZE = 0.75;

export function drawArea(area: MechanicArea): AreaShape {
  switch (area.kind) {
    case 'circle':
      return drawCircle(area);
    case 'cone':
      return drawCone(area);
    default:
      return assertNever(area);
  }
}

/** Puts an area on the drawing of a room, as the `transform` of an SVG. Only a cone turns with its enemy. */
export function placeArea(area: MechanicArea, { x, y, facing }: Place): string {
  const move = `translate(${drawPoint(-y, -x)})`;
  if (area.kind !== 'cone') {
    return move;
  }
  const turn = (area.isBehind ? 180 : 0) - (facing * 180) / Math.PI;
  return `${move} rotate(${turn.toFixed(1)})`;
}

function drawCircle({ radius, isHelpful }: Circle): AreaShape {
  const arc = `A${radius.toString()} ${radius.toString()} 0 0 1`;
  const [north, south] = [drawPoint(0, -radius), drawPoint(0, radius)];
  return {
    outline: `M${north}${arc} ${south}${arc} ${north}Z`,
    hatching: isHelpful ? drawPluses(radius) : drawLines(radius),
  };
}

/** The lines go up to the right. */
function drawLines(radius: number): string {
  const lines = spread(radius, GAP).map((offset) => {
    const half = Math.sqrt(radius ** 2 - offset ** 2);
    const near = (offset - half) * Math.SQRT1_2;
    const far = (offset + half) * Math.SQRT1_2;
    return `M${drawPoint(near, far)}L${drawPoint(far, near)}`;
  });
  return lines.join('');
}

/** None of the plus signs is in the middle, where the icon is, and none touches the edge. */
function drawPluses(radius: number): string {
  const offsets = spread(radius, PLUS_GAP);
  return offsets
    .flatMap((x) => offsets.map((y) => ({ x, y })))
    .filter(({ x, y }) => Math.hypot(x, y) + PLUS_SIZE < radius)
    .map(({ x, y }) => {
      const across = `M${drawPoint(x - PLUS_SIZE, y)}L${drawPoint(x + PLUS_SIZE, y)}`;
      return `${across}M${drawPoint(x, y - PLUS_SIZE)}L${drawPoint(x, y + PLUS_SIZE)}`;
    })
    .join('');
}

function drawCone({ angle, reach }: Cone): AreaShape {
  const lines = spread(angle, TURN).map(
    (turn) => `M${drawTurned(turn, reach / 4)}L${drawTurned(turn, reach)}`,
  );
  const isWide = angle > 90 ? '1' : '0';
  const arc = `A${reach.toString()} ${reach.toString()} 0 ${isWide} 1`;
  return {
    outline: `M0 0L${drawTurned(-angle, reach)}${arc} ${drawTurned(angle, reach)}Z`,
    hatching: lines.join(''),
  };
}

/** Gives numbers with the same distance from each other on both sides of 0, and none at the limit. */
function spread(limit: number, distance: number): number[] {
  const count = Math.ceil(limit / distance - 0.5);
  return Array.from({ length: 2 * count }, (_, index) => (index - count + 0.5) * distance);
}

/** A point this far from the tip of a cone, which is turned to the east by a number of degrees. */
function drawTurned(turn: number, distance: number): string {
  const angle = (turn * Math.PI) / 180;
  return drawPoint(Math.sin(angle) * distance, -Math.cos(angle) * distance);
}

/** In the coordinates of an SVG, where x grows to the east and y to the south. */
function drawPoint(x: number, y: number): string {
  return `${x.toFixed(2)} ${y.toFixed(2)}`;
}
