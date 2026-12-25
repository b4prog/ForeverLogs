import type { AuraSpan } from '../combat-log/find-auras';
import type { Counts, Period } from './chart-scale';
import { type Grouping, type GroupName, nameGroup, nameUnit, type Players } from './group-hits';
import { isInRange, limitsOf, type TimeRange } from './time-range';

/** Auras with something in common, such as the spell or the player who had them. */
export interface AuraGroup extends GroupName, Counts {
  spans: AuraSpan[];
}

/** What the auras of a group add up to in a part of the fight. */
export interface AuraSums {
  /** The part of the time in which at least one of them was active, from 0 to 1. */
  uptime: number;
  /** How often they were cast. Those that were already active at the start count too. */
  count: number;
  /** How many units had them. */
  targets: number;
  /** While they were active. 0 if they do not stack. */
  averageStacks: number;
  mostStacks: number;
}

/** Puts auras together, in the order of the names. The duration of the fight is in milliseconds. */
export function groupAuras(
  spans: readonly AuraSpan[],
  grouping: Grouping,
  players: Players,
  duration: number,
): AuraGroup[] {
  const groups = new Map<string, GroupName & { spans: AuraSpan[] }>();
  for (const span of spans) {
    const name = nameAura(span, grouping, players);
    const group = groups.get(name.id) ?? { ...name, spans: [] };
    group.spans.push(span);
    groups.set(name.id, group);
  }
  return [...groups.values()]
    .map((group) => ({ ...group, ...countAuras(group.spans, duration) }))
    .sort((group, other) => group.name.localeCompare(other.name));
}

/**
 * Tells which group has the aura. If it is not about a player, a creature stands in for the player: the
 * friend of the raid who had it, or the enemy that cast it.
 */
export function nameAura(span: AuraSpan, grouping: Grouping, players: Players): GroupName {
  const { isOnEnemy, player, source, target } = span;
  if (grouping === 'player' && player === undefined) {
    return nameUnit(isOnEnemy ? source : target, players);
  }
  return nameGroup(span, grouping, players);
}

/** Tells how many there were at each time. The stacks of different auras do not add up to anything. */
export function countAuras(spans: readonly AuraSpan[], duration: number): Counts {
  const names = new Set(spans.map(({ spell }) => spell.name));
  const hasStacks = spans.some(({ stacks }) => stacks.some(({ count }) => count > 1));
  return names.size === 1 && hasStacks
    ? { unit: 'stacks', periods: overlay(spans.flatMap(listStacks), duration) }
    : { unit: 'active', periods: overlay(spans.map(countOnce), duration) };
}

/** Adds up what a part of the fight has of a group. The duration of the fight is in milliseconds. */
export function addUpAuras(
  { spans, unit, periods }: AuraGroup,
  range: TimeRange,
  duration: number,
): AuraSums {
  const { start, end } = limitsOf(range, duration);
  const isIn = (time: number) => isInRange(time, range, duration);
  const isThere = ({ from, to }: Pick<Period, 'from' | 'to'>) =>
    isIn(from) || (from < start && to > start);
  const timeOf = ({ from, to }: Period) => Math.max(0, Math.min(to, end) - Math.max(from, start));
  const found = spans.filter(isThere);
  const active = periods.filter(({ count }) => count > 0);
  const stacks = unit === 'stacks' ? found.flatMap(listStacks).filter(isThere) : [];
  return {
    uptime: addUp(active, timeOf) / (end - start),
    count: found.length + found.flatMap(({ renewals }) => renewals).filter(isIn).length,
    targets: new Set(found.map(({ target }) => target.guid)).size,
    averageStacks:
      addUp(stacks, (period) => period.count * timeOf(period)) / (addUp(stacks, timeOf) || 1),
    mostStacks: Math.max(0, ...stacks.map(({ count }) => count)),
  };
}

/** Adds the counts of periods that overlap. */
function overlay(periods: readonly Period[], duration: number): Period[] {
  const changes = new Map([0, duration].map((time) => [time, 0]));
  for (const { from, to, count } of periods) {
    changes.set(from, (changes.get(from) ?? 0) + count);
    changes.set(to, (changes.get(to) ?? 0) - count);
  }
  const sums: Period[] = [];
  let count = 0;
  let from = 0;
  for (const to of [...changes.keys()].sort((time, other) => time - other).slice(1)) {
    const last = sums.at(-1);
    count += changes.get(from) ?? 0;
    if (last?.count === count) {
      last.to = to;
    } else {
      sums.push({ from, to, count });
    }
    from = to;
  }
  return sums;
}

function countOnce({ from, to }: AuraSpan): Period {
  return { from, to, count: 1 };
}

function listStacks({ to, stacks }: AuraSpan): Period[] {
  return stacks.map(({ time, count }, index) => ({
    from: time,
    to: stacks[index + 1]?.time ?? to,
    count,
  }));
}

function addUp(periods: readonly Period[], amount: (period: Period) => number): number {
  return periods.reduce((sum, period) => sum + amount(period), 0);
}
