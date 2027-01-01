import type { Cast } from '../combat-log/find-casts';
import { formatWhole } from '../fight/format-number';
import { collect, type GroupName, nameGroup, type Players } from '../fight/group-hits';
import { formatExactTime, formatTime } from '../fight/time-range';
import { listTimes } from '../fight/timeline';
import { NO_SPELL } from '../spell-icon/no-spell';
import type { Cover } from '../survival-analysis/find-covers';
import type { Impact } from '../survival-analysis/find-impacts';
import { describeHit, nameSource } from './describe-survival';
import { drawBlock, drawTick } from './draw-tracks';
import { findNearest, type Reader, type Track } from './track';

/** From 0 to 1 of the height. */
const AVOIDED_HEIGHT = 0.4;
const CAST_HEIGHT = 0.5;

/** An ability of an enemy that hit the player, or that the player avoided. */
export interface AbilityTrack extends Track {
  /** As in `nameGroup`. */
  ability: string;
}

/** What else the log and the site know about the abilities of the enemies. */
export interface AbilityContext {
  casts: readonly Cast[];
  players: Players;
  /** The IDs of the spells that hit a tank harder than anything else. */
  tankBusters: ReadonlySet<number>;
}

/** Lists what attacked the player: first the tank busters, and then what did the most damage. */
export function listAbilities(covers: readonly Cover[], context: AbilityContext): AbilityTrack[] {
  const impacts = covers.map(({ impact }) => impact);
  return collect(impacts, (impact) => nameGroup(impact, 'ability', context.players))
    .map(({ name, things }) => {
      const isTankBuster = things.some(({ spell }) => spell && context.tankBusters.has(spell.id));
      return {
        isTankBuster,
        damage: things.reduce((sum, { amount }) => sum + amount, 0),
        track: drawAbility(name, things, isTankBuster, context),
      };
    })
    .sort(
      (one, other) =>
        Number(other.isTankBuster) - Number(one.isTankBuster) || other.damage - one.damage,
    )
    .map(({ track }) => track);
}

function drawAbility(
  { id, name, spellId = NO_SPELL }: GroupName,
  impacts: readonly Impact[],
  isTankBuster: boolean,
  { casts, players }: AbilityContext,
): AbilityTrack {
  const slow = casts.filter(
    ({ isByEnemy, spell, from, time }) => isByEnemy && spell.name === name && from < time,
  );
  const drawHits = (isAvoided: boolean, height: number) =>
    impacts
      .filter(({ avoidedBy }) => (avoidedBy !== undefined) === isAvoided)
      .map(({ time }) => drawTick(time, height))
      .join('');
  return {
    ...{ id: `ability/${id}`, ability: id, name, spellId },
    detail: isTankBuster ? 'tank buster' : undefined,
    shapes: [
      {
        kind: 'cast',
        path: slow
          .map(({ from, time: to }) => drawBlock({ from, to, height: CAST_HEIGHT }))
          .join(''),
      },
      { kind: isTankBuster ? 'buster' : 'hit', path: drawHits(false, 1) },
      { kind: 'avoided', path: drawHits(true, AVOIDED_HEIGHT) },
    ],
    figure: `${formatWhole(impacts.length)}×`,
    summary: listTimes(
      impacts.map((impact) => `${formatTime(impact.time / 1000)} ${describeHit(impact)}`),
    ),
    read: readAbility(impacts, slow, players),
  };
}

function readAbility(impacts: readonly Impact[], casts: readonly Cast[], players: Players): Reader {
  return (time, reach) => {
    const impact = findNearest(impacts, time, reach);
    if (impact) {
      const source = nameSource(impact, players);
      return `${formatExactTime(impact.time)} ${describeHit(impact)}, from ${source}`;
    }
    const cast = casts.find(({ from, time: to }) => from <= time && time <= to);
    return cast && describeCast(cast);
  };
}

function describeCast({ from, time, isFinished }: Cast): string {
  const end = isFinished ? `finished at ${formatExactTime(time)}` : 'not finished';
  return `Cast from ${formatExactTime(from)}, ${end}`;
}
