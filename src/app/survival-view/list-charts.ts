import { findTicks } from '../fight/chart-scale';
import { formatDecimal, formatWhole } from '../fight/format-number';
import type { Players } from '../fight/group-hits';
import { formatExactTime } from '../fight/time-range';
import type { Cover } from '../survival-analysis/find-covers';
import { findHealthAt, type HealthStep } from '../survival-analysis/find-health';
import type { Impact } from '../survival-analysis/find-impacts';
import { findPressure, type PressureStep } from '../survival-analysis/find-pressure';
import type { Recovery } from '../survival-analysis/find-recoveries';
import type { PlayerSurvival } from '../survival-analysis/survival-record';
import {
  describeHealth,
  describeHit,
  describeRecovery,
  describeStep,
  nameAbility,
  nameProvider,
} from './describe-survival';
import {
  type Bar,
  drawBars,
  drawBlock,
  drawHealth,
  drawPressure,
  drawTick,
  findHighestBar,
  joinBars,
} from './draw-tracks';
import { findNearest, type Reader } from './track';
import type { ChartKey, ChartShape } from './track-chart';

/** From 0 to 1. With less health than this, most tanks die of the next big hit. */
const LOW_HEALTH = 0.3;

/** From 0 to 1 of the height. What a player avoided leaves a mark below any hit next to it. */
const AVOIDED_HEIGHT = 0.08;

/** From 0 to 1. Shields can lift the line above the last one. */
const PERCENT_TICKS: readonly number[] = [0, 0.5, 1];

/** What `TrackChart` needs to show some numbers at each time of the fight. */
export interface Chart {
  name: string;
  keys: readonly ChartKey[];
  shapes: readonly ChartShape[];
  /** The number at the top of the chart. */
  top: number;
  /** Round numbers from 0 to the last one that is not above the top. */
  ticks: readonly number[];
  /** Whether the numbers are parts from 0 to 1. */
  isPercent: boolean;
  /** What the chart shows, for those who do not see it. */
  summary: string;
  read: Reader;
}

interface HealthSettings {
  /** Shows parts of the maximum instead of points. Where the maximum is unknown, there is a gap. */
  isPercent: boolean;
  hasShields: boolean;
}

/** Shows how healthy the player was, as far as the log tells. */
export function drawHealthChart(
  { steps, dead }: PlayerSurvival,
  { isPercent, hasShields }: HealthSettings,
): Chart {
  const read = (value: number | undefined, { max }: HealthStep) =>
    value !== undefined && isPercent ? divide(value, max) : value;
  const healthOf = (step: HealthStep) => read(step.health, step);
  const shieldOf = (step: HealthStep) => (hasShields ? (read(step.absorb, step) ?? 0) : 0);
  const maxOf = (step: HealthStep) => read(step.max, step);
  const shown = steps.filter((step) => healthOf(step) !== undefined);
  const highest = shown.flatMap((step) => [
    maxOf(step) ?? 0,
    (healthOf(step) ?? 0) + shieldOf(step),
  ]);
  const top = Math.max(1, ...highest);
  const scale = (value: number | undefined) => (value === undefined ? undefined : value / top);
  const health = drawHealth(shown, (step) => scale(healthOf(step)));
  const shields = shown.filter((step) => shieldOf(step) > 0);
  const isLow = ({ health: points, max }: HealthStep) => (divide(points, max) ?? 1) < LOW_HEALTH;
  return {
    name: 'Health',
    keys: [
      { kind: 'maximum', name: 'Maximum' },
      { kind: 'low', name: `Below ${formatWhole(100 * LOW_HEALTH)}%` },
      ...(shields.length > 0 ? [{ kind: 'shield' as const, name: 'Left in shields' }] : []),
    ],
    shapes: [
      { kind: 'area', path: health.area },
      { kind: 'low', path: drawHealth(shown.filter(isLow), (step) => scale(healthOf(step))).area },
      {
        kind: 'shield',
        path: shields
          .map((step) => {
            const bottom = (healthOf(step) ?? 0) / top;
            return drawBlock({ ...step, height: bottom + shieldOf(step) / top }, bottom);
          })
          .join(''),
      },
      { kind: 'maximum', path: drawMaximum(shown, (step) => scale(maxOf(step))) },
      { kind: 'estimate', path: health.estimate },
      { kind: 'line', path: health.known },
    ],
    top,
    ticks: isPercent ? PERCENT_TICKS : listTicks(top),
    isPercent,
    summary: summarizeHealth(steps),
    read: (time) => {
      if (dead.some(({ from, to }) => from <= time && time < to)) {
        return 'Dead';
      }
      const step = findHealthAt(steps, time);
      const shield = step?.absorb ? `, ${formatWhole(step.absorb)} left in shields` : '';
      return `${describeStep(step)}${shield}`;
    },
  };
}

function divide(value: number, max?: number): number | undefined {
  return max === undefined ? undefined : value / max;
}

/** The maximum does not depend on the health, so its line is the same when the health is an estimate. */
function drawMaximum(
  steps: readonly HealthStep[],
  heightOf: (step: HealthStep) => number | undefined,
): string {
  return drawHealth(
    steps.map((step) => ({ ...step, isEstimate: false })),
    heightOf,
  ).known;
}

function listTicks(top: number): number[] {
  return findTicks([top]).filter((tick) => tick <= top);
}

/** Leaves out the health that a deadly hit left, which would be the lowest in each fight with a death. */
function summarizeHealth(steps: readonly HealthStep[]): string {
  const [lowest] = steps
    .filter(({ health }) => health > 0)
    .sort((one, other) => one.health - other.health);
  return lowest
    ? `The lowest while alive was ${describeHealth(lowest.health, lowest.max)} at ${formatExactTime(lowest.from)}`
    : 'The log does not tell the health of this player';
}

interface DamageSettings {
  /** In seconds. 0 for no line. */
  window: number;
  /** The duration of the fight, in milliseconds. */
  duration: number;
  /** Whether a hit stands out from the others. */
  isMarked: (cover: Cover) => boolean;
  players: Players;
}

type DamagePart = 'lost' | 'absorbed';

/** Shows each hit on the player, and how much damage they add up to in a short time. */
export function drawDamageChart(covers: readonly Cover[], settings: DamageSettings): Chart {
  const { window, duration, isMarked, players } = settings;
  const impacts = covers.map(({ impact }) => impact);
  const pressure: PressureStep[] =
    window > 0
      ? findPressure(impacts, window * 1000).map(({ time, amount }) => ({
          time,
          amount: amount / window,
        }))
      : [];
  const highest = findHighestBar(joinBars(impacts.map(cutDamage)));
  const top = Math.max(1, highest, ...pressure.map(({ amount }) => amount));
  const draw = (isFaded: boolean) =>
    drawHits(
      covers.filter((cover) => isMarked(cover) !== isFaded).map(({ impact }) => impact),
      top,
    ).map((shape) => ({ ...shape, isFaded }));
  return {
    name: 'Damage taken',
    keys: [
      { kind: 'damage', name: 'Each hit' },
      { kind: 'absorbed', name: 'Absorbed' },
      { kind: 'avoided', name: 'Avoided' },
      ...(window > 0
        ? [{ kind: 'pressure' as const, name: `Per second, last ${nameWindow(window)}` }]
        : []),
    ],
    shapes: [
      ...draw(true),
      ...draw(false),
      { kind: 'pressure', path: window > 0 ? drawPressure(pressure, top, duration) : '' },
    ],
    top,
    ticks: listTicks(top),
    isPercent: false,
    summary: `${formatWhole(impacts.length)} attacks. The list of events has each of them`,
    read: (time, reach) => {
      const impact = findNearest(impacts, time, reach);
      const hit = impact && describeNamedHit(impact, players);
      const rate = window > 0 ? `${formatWhole(findAmount(pressure, time))} per second` : undefined;
      return [hit, rate].filter((text) => text).join(' · ') || undefined;
    },
  };
}

function cutDamage({ time, amount, absorbed }: Impact): Bar<DamagePart> {
  return { time, parts: { lost: amount - absorbed, absorbed } };
}

function drawHits(impacts: readonly Impact[], top: number): ChartShape[] {
  const bars = joinBars(impacts.filter(({ avoidedBy }) => !avoidedBy).map(cutDamage));
  const [lost = '', absorbed = ''] = drawBars(bars, ['lost', 'absorbed'], top);
  const avoided = impacts
    .filter(({ avoidedBy }) => avoidedBy)
    .map(({ time }) => drawTick(time, AVOIDED_HEIGHT))
    .join('');
  return [
    { kind: 'damage', path: lost },
    { kind: 'absorbed', path: absorbed },
    { kind: 'avoided', path: avoided },
  ];
}

function describeNamedHit(impact: Impact, players: Players): string {
  return `${formatExactTime(impact.time)} ${nameAbility(impact, players)}, ${describeHit(impact)}`;
}

/** Such as `3 s`. */
export function nameWindow(window: number): string {
  return `${Number.isInteger(window) ? formatWhole(window) : formatDecimal(window)} s`;
}

function findAmount(steps: readonly PressureStep[], time: number): number {
  return steps.filter((step) => step.time <= time).at(-1)?.amount ?? 0;
}

type HealPart = 'own' | 'other' | 'over';

/** Shows each heal on the player, and apart from it what the player did not need. */
export function drawHealChart(recoveries: readonly Recovery[], players: Players): Chart {
  const bars = joinBars(recoveries.map(cutHeal));
  const top = Math.max(1, findHighestBar(bars));
  const order: readonly HealPart[] = ['own', 'other', 'over'];
  const paths = drawBars(bars, order, top);
  const sum = (part: HealPart) =>
    formatWhole(recoveries.reduce((all, recovery) => all + cutHeal(recovery).parts[part], 0));
  return {
    name: 'Healing received',
    keys: [
      { kind: 'own', name: 'Own' },
      { kind: 'other', name: 'From others' },
      { kind: 'over', name: 'Overhealing' },
    ],
    shapes: order.map((kind, index) => ({ kind, path: paths[index] ?? '' })),
    top,
    ticks: listTicks(top),
    isPercent: false,
    summary: `${sum('own')} from the player, ${sum('other')} from others, ${sum('over')} overhealing`,
    read: (time, reach) => {
      const recovery = findNearest(recoveries, time, reach);
      return recovery && describeNamedHeal(recovery, players);
    },
  };
}

function cutHeal({ time, amount, overhealing, isOwn }: Recovery): Bar<HealPart> {
  return {
    time,
    parts: { own: isOwn ? amount : 0, other: isOwn ? 0 : amount, over: overhealing },
  };
}

function describeNamedHeal(recovery: Recovery, players: Players): string {
  const { time, spell, provider } = recovery;
  const name = `${spell.name} from ${nameProvider(provider, players)}`;
  return `${formatExactTime(time)} ${name}, ${describeRecovery(recovery)}`;
}
