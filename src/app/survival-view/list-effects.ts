import type { Spell } from '../combat-log/log-event';
import type { Activation } from '../defenses/defense';
import { formatWhole } from '../fight/format-number';
import { nameUnit, type Players } from '../fight/group-hits';
import { formatExactTime, formatTime } from '../fight/time-range';
import { listTimes } from '../fight/timeline';
import { findActiveTime } from '../survival-analysis/find-active-time';
import type { Influence } from '../survival-analysis/find-influences';
import type { Use } from '../survival-analysis/find-uses';
import type { PlayerSurvival, SurvivalRecord } from '../survival-analysis/survival-record';
import {
  describeInfluence,
  describeOutcome,
  describeShare,
  describeUse,
  nameEffect,
} from './describe-survival';
import { drawBlock, drawTick } from './draw-tracks';
import { EFFECT_GROUPS, type EffectRow, groupEffects } from './group-effects';
import { findNearest, type Reader, type TextAt, type Track, type TrackShape } from './track';

/** From 0 to 1 of the height. A single stack has to stay easy to see. */
const MIN_STACK_HEIGHT = 0.3;

/** What a player decides to use comes before what happens anyway. */
const ACTIVATIONS: readonly Activation[] = [
  'cooldown',
  'use',
  'rotation',
  'proc',
  'upkeep',
  'standing',
  'passive',
];

/** The effects of a player, and those of the attackers. */
export interface EffectTracks {
  /** What counts as protection, and the risks. Each group of `EFFECT_GROUPS` is there if it has any. */
  groups: { id: string; name: string; tracks: readonly Track[] }[];
  /** What is there for most of a fight, such as a stance, and does not count: see `isCounted`. */
  lasting: readonly Track[];
}

export function listEffects(survival: PlayerSurvival, players: Players): EffectTracks {
  const rows = groupEffects(survival).sort(
    (one, other) =>
      rankActivation(one) - rankActivation(other) || one.spell.name.localeCompare(other.spell.name),
  );
  const isShown = ({ isCounted, group }: EffectRow) => isCounted || group === 'risk';
  const draw = (row: EffectRow) => drawEffect(row, survival, players);
  const groups = EFFECT_GROUPS.map(({ id, name }) => {
    const own = rows.filter((row) => row.group === id);
    return { id, name, tracks: own.filter(isShown).map(draw), others: own };
  });
  return {
    groups: groups.filter(({ tracks }) => tracks.length > 0),
    lasting: groups.flatMap(({ name, others }) =>
      others
        .filter((row) => !isShown(row))
        .map(draw)
        .map((track) => ({ ...track, detail: track.detail ?? name.toLowerCase() })),
    ),
  };
}

function rankActivation({ defense }: EffectRow): number {
  return ACTIVATIONS.indexOf(defense.activation);
}

function drawEffect(row: EffectRow, survival: PlayerSurvival, players: Players): Track {
  const { id, spell, enemy, influences, uses, group, defense } = row;
  const isRisk = group === 'risk';
  const moments = uses.map((use) => ({ time: use.time, text: describeUse(use, players) }));
  return {
    ...{ id, spellId: spell.id },
    name: nameEffect(spell.name, defense),
    detail: enemy && `on ${nameUnit(enemy, players).name}`,
    shapes: [
      { kind: isRisk ? 'risk' : 'active', path: drawInfluences(influences) },
      { kind: 'edge', path: influences.map(drawEdges).join('') },
      { kind: isRisk ? 'moment' : 'use', path: drawMoments(moments) },
    ],
    figure: countEffect(influences, uses, survival),
    summary: summarize(influences, moments),
    read: readEffect(influences, moments, players),
  };
}

/** Shows a spell that the visitor wants to keep in sight. It looks the same whatever the catalog knows about it. */
export function drawPin(
  spellId: number,
  survival: PlayerSurvival,
  record: SurvivalRecord,
  players: Players,
): Track {
  const influences = survival.influences.filter(({ span }) => span.spell.id === spellId);
  const moments = findMoments(spellId, survival, record, players);
  const name = findSpell(spellId, survival, record)?.name;
  const shapes: TrackShape[] = [
    { kind: 'pinned', path: drawInfluences(influences) },
    { kind: 'edge', path: influences.map(drawEdges).join('') },
    { kind: 'moment', path: drawMoments(moments) },
  ];
  const readPeriod = readEffect(influences, [], players);
  return {
    ...{ id: `pin/${spellId.toString()}`, spellId, shapes },
    name: name ?? `Spell ${spellId.toString()}`,
    detail: name === undefined ? 'not in this try' : `ID ${spellId.toString()}`,
    figure: countEffect(influences, moments, survival),
    summary: summarize(influences, moments) || 'Nothing',
    read: (time, reach) => {
      const moment = findNearest(moments, time, reach);
      return moment ? describeMoment(moment) : readPeriod(time, reach);
    },
  };
}

/** Lists the hits and the heals of a spell on the player, and the casts of anybody. */
function findMoments(
  spellId: number,
  { impacts, recoveries }: PlayerSurvival,
  { record }: SurvivalRecord,
  players: Players,
): TextAt[] {
  const isMeant = (thing: { spell?: Spell }) => thing.spell?.id === spellId;
  return [
    ...impacts
      .filter(isMeant)
      .map((impact) => ({ time: impact.time, text: describeOutcome(impact) })),
    ...recoveries
      .filter(isMeant)
      .map(({ time, amount }) => ({ time, text: `${formatWhole(amount)} healed` })),
    ...record.casts
      .filter((cast) => isMeant(cast) && cast.isFinished)
      .map(({ time, source }) => ({ time, text: `cast by ${nameUnit(source, players).name}` })),
  ].sort((one, other) => one.time - other.time);
}

function findSpell(
  spellId: number,
  { influences, impacts, recoveries }: PlayerSurvival,
  { record }: SurvivalRecord,
): Spell | undefined {
  const isMeant = (spell?: Spell) => spell?.id === spellId;
  return (
    influences.map(({ span }) => span.spell).find(isMeant) ??
    [...impacts, ...recoveries, ...record.casts].map(({ spell }) => spell).find(isMeant)
  );
}

/** Draws when it was active. With more stacks it is higher, and without any it is as high as the row. */
function drawInfluences(influences: readonly Influence[]): string {
  const counts = influences.flatMap(({ span }) => span.stacks.map(({ count }) => count));
  const most = Math.max(1, ...counts);
  return influences.map((influence) => drawStacks(influence, most)).join('');
}

function drawStacks({ from, to, span }: Influence, most: number): string {
  const steps = span.stacks.filter(({ time }) => time < to);
  return steps
    .map(({ time, count }, index) => {
      const height = MIN_STACK_HEIGHT + ((1 - MIN_STACK_HEIGHT) * Math.min(count, most)) / most;
      const end = steps[index + 1]?.time ?? to;
      const start = Math.max(from, time);
      return start < end ? drawBlock({ from: start, to: end, height }) : '';
    })
    .join('');
}

/** Marks where the log has the start or the end of an effect. Any other one is only assumed. */
function drawEdges({ from, to, start, end }: Influence): string {
  return [
    ...(start.evidence === 'observed' ? [drawTick(from)] : []),
    ...(end.evidence === 'observed' ? [drawTick(to)] : []),
  ].join('');
}

function drawMoments(moments: readonly TextAt[]): string {
  return moments.map(({ time }) => drawTick(time)).join('');
}

/** How long it was active, or how often somebody used it if it does not last. */
function countEffect(
  influences: readonly Influence[],
  moments: readonly (Use | TextAt)[],
  survival: PlayerSurvival,
): string {
  return influences.length > 0
    ? describeShare(findActiveTime(influences, survival))
    : `${formatWhole(moments.length)}×`;
}

function summarize(influences: readonly Influence[], moments: readonly TextAt[]): string {
  return listTimes([
    ...influences.map(({ from, to }) => `${formatTime(from / 1000)} to ${formatTime(to / 1000)}`),
    ...moments.map(({ time, text }) => `${formatTime(time / 1000)} ${text}`),
  ]);
}

function readEffect(
  influences: readonly Influence[],
  moments: readonly TextAt[],
  players: Players,
): Reader {
  return (time, reach) => {
    const active = influences.filter(({ from, to }) => from <= time && time < to);
    if (active.length > 0) {
      return active.map((influence) => describeInfluence(influence, players, time)).join('; ');
    }
    const moment = findNearest(moments, time, reach);
    return moment && describeMoment(moment);
  };
}

function describeMoment({ time, text }: TextAt): string {
  return `${formatExactTime(time)} ${text}`;
}
