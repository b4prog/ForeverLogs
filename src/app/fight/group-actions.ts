import type { FilterOption } from '../shared/filter-select';
import type { Action } from './action';
import type { ActionSide, ActionView } from './action-view';
import { type Grouping, type GroupName, nameGroup, nameUnit, type Players } from './group-hits';
import { isInRange, type TimeRange } from './time-range';

/** What actions add up to in a part of the fight. */
export interface ActionSums {
  /** Only those that were done. */
  count: number;
  undone: number;
  /** How long those took that were done, in seconds. */
  averageTime: number;
}

/** What tells the group of an action. A cast that failed has it too. */
export type Named = Pick<Action, 'player' | 'source' | 'target' | 'spell'>;

/** What the visitor calls a cast without a target, such as one on the whole raid. */
const NO_TARGET: GroupName = { id: 'none', name: 'No target' };

/** Tells which group has the action. */
export function nameAction(
  action: Named,
  grouping: Grouping,
  { whom }: Pick<ActionSide, 'whom'>,
  players: Players,
): GroupName {
  if (grouping === whom) {
    return action.target ? nameUnit(action.target, players) : NO_TARGET;
  }
  return nameGroup(action, grouping, players);
}

/**
 * Describes an action, such as `Frostbolt on Frost Warden by Ilvara`. It leaves out what the visitor already
 * knows: what the row is about, and what is the same for the whole table.
 */
export function describeAction(
  action: Action,
  { preposition }: Pick<ActionView, 'preposition'>,
  { who, whom }: Pick<ActionSide, 'who' | 'whom'>,
  known: ReadonlySet<Grouping>,
  players: Players,
): string {
  const { player, source, target, tool, spell } = action;
  const nameOf = (grouping: Grouping) => nameAction(action, grouping, { whom }, players).name;
  const parts = [
    known.has('ability') ? '' : spell.name,
    known.has(whom) || !target ? '' : `${preposition} ${nameOf(whom)}`,
    known.has(who) || !(player ?? source) ? '' : `by ${nameOf(who)}`,
    tool ? `with ${tool.name}` : '',
  ];
  return parts.filter((part) => part !== '').join(' ');
}

/** Completes a sentence with the target that the visitor chose, such as ` on Frost Warden`. */
export function describeTarget(
  target: FilterOption | undefined,
  { preposition }: Pick<ActionView, 'preposition'>,
): string {
  if (!target) {
    return '';
  }
  return target.id === NO_TARGET.id ? ' without a target' : ` ${preposition} ${target.name}`;
}

/** Adds up what a part of the fight has. The duration of the fight is in milliseconds. */
export function addUpActions(
  actions: readonly Action[],
  range: TimeRange,
  duration: number,
): ActionSums {
  const found = actions.filter(({ time }) => isInRange(time, range, duration));
  const done = found.filter(({ isDone }) => isDone);
  const time = done.reduce((sum, action) => sum + action.time - action.from, 0);
  return {
    count: done.length,
    undone: found.length - done.length,
    averageTime: time / (1000 * Math.max(1, done.length)),
  };
}
