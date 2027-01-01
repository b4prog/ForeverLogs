import { formatWhole } from '../fight/format-number';
import { formatExactTime } from '../fight/time-range';
import type { Cover, CoverStatus } from '../survival-analysis/find-covers';
import { describeStatus, STATUS_NAMES } from './describe-survival';
import { drawTick } from './draw-tracks';
import { findNearest, type Track } from './track';

/** From 0 to 1 of the height. So the color alone does not tell how well a player was protected. */
const STATUS_HEIGHTS: Readonly<Record<CoverStatus, number>> = {
  covered: 1,
  unsure: 0.65,
  open: 0.35,
  avoided: 0.15,
};
const STATUSES = Object.keys(STATUS_HEIGHTS) as CoverStatus[];

/** Shows at each hit how well the player was protected. */
export function drawCovers(covers: readonly Cover[]): Track {
  const count = (status: CoverStatus) =>
    formatWhole(covers.filter((cover) => cover.status === status).length);
  const marks = covers.map(({ impact: { time }, status }) => ({ time, status }));
  return {
    id: 'covers',
    name: 'Protection at each hit',
    shapes: STATUSES.map((status) => ({
      kind: status,
      path: marks
        .filter((mark) => mark.status === status)
        .map(({ time }) => drawTick(time, STATUS_HEIGHTS[status]))
        .join(''),
    })),
    figure: `${count('covered')}/${formatWhole(covers.length)}`,
    summary: STATUSES.map((status) => `${STATUS_NAMES[status]} ${count(status)}`).join(', '),
    read: (time, reach) => {
      const mark = findNearest(marks, time, reach);
      return mark && `${formatExactTime(mark.time)} ${describeStatus(mark.status)}`;
    },
  };
}
