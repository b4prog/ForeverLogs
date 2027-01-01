import { formatWhole } from '../fight/format-number';
import { collect, type Players } from '../fight/group-hits';
import { formatExactTime, formatTime } from '../fight/time-range';
import { listTimes } from '../fight/timeline';
import type { Recovery } from '../survival-analysis/find-recoveries';
import { describeRecovery, nameProvider } from './describe-survival';
import { drawTick } from './draw-tracks';
import { findNearest, type Track } from './track';

/** From 0 to 1 of the height. This is for a heal that the player did not need. */
const USELESS_HEIGHT = 0.4;

/** Lists who healed the player with what, with the most healing first. */
export function listHeals(recoveries: readonly Recovery[], players: Players): Track[] {
  const nameHeal = ({ spell, provider }: Recovery) => ({
    id: `heal/${spell.name}/${provider.unit?.guid ?? ''}`,
    name: spell.name,
  });
  return collect(recoveries, nameHeal)
    .map(({ name: { id, name }, things }) => ({
      amount: things.reduce((sum, { amount }) => sum + amount, 0),
      track: { id, name, ...drawHeals(things, players) },
    }))
    .sort((one, other) => other.amount - one.amount)
    .map(({ track }) => track);
}

function drawHeals(recoveries: readonly Recovery[], players: Players): Omit<Track, 'id' | 'name'> {
  const [first] = recoveries;
  return {
    detail: first && `from ${nameProvider(first.provider, players)}`,
    spellId: first?.spell.id,
    shapes: [
      {
        kind: first?.isOwn ? 'own' : 'other',
        path: recoveries
          .map(({ time, amount }) => drawTick(time, amount > 0 ? 1 : USELESS_HEIGHT))
          .join(''),
      },
    ],
    figure: formatWhole(recoveries.reduce((sum, { amount }) => sum + amount, 0)),
    summary: listTimes(
      recoveries.map(
        (recovery) => `${formatTime(recovery.time / 1000)} ${describeRecovery(recovery)}`,
      ),
    ),
    read: (time, reach) => {
      const recovery = findNearest(recoveries, time, reach);
      return recovery && `${formatExactTime(recovery.time)} ${describeRecovery(recovery)}`;
    },
  };
}
