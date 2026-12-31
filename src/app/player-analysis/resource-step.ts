import { timeInFight } from '../combat-log/hit';
import type { EnergizeEvent, StateEvent } from '../combat-log/log-event';
import { type ResourceKind, RESOURCES } from '../combat-log/track';
import type { Period } from './period';
import type { PlayerRecord } from './player-record';

/** The states in the log count rage in tenths. */
const TENTHS = 10;

/** In milliseconds. If a resource did not change for longer, nothing came back. */
const MAX_AGE = 4000;

/**
 * What happened to a resource of a player from one event that shows it to the next one. All amounts are as the game
 * shows them.
 */
export interface ResourceStep extends Period {
  /** The later one of both events. */
  event: StateEvent;
  /** What the player had at the start, with what the cast there cost. */
  before: number;
  /** What casts cost since then. One can have cost less, such as an attack that the enemy dodged. */
  spent: number;
  /** What the player had at the end, with what the cast there cost. */
  after: number;
  /** What the player has room for. */
  max: number;
  /** What came from the event, such as from a potion. This is a part of what the player had at the end. */
  given: number;
  /** What the event could not give anymore, because the bar was full. */
  missed: number;
  /** When a cast last cost some of it, up to the start. Endlessly long ago if none did. */
  lastCost: number;
}

/** What an event shows of a resource. */
interface Level {
  event: StateEvent;
  /** In milliseconds after the pull. */
  time: number;
  /** Before the cost of the cast, if the event is one. */
  amount: number;
  /** What the cast cost, as the log has it. */
  cost: number;
  max: number;
}

/** Lists the steps in the order of time. The player can have had another resource in between, such as in a form. */
export function listSteps(record: PlayerRecord, kind: ResourceKind): ResourceStep[] {
  const levels = listLevels(record, kind);
  const costs = learnCosts(levels);
  let lastCost = -Infinity;
  return levels.slice(1).flatMap(({ event, time, amount, max }, index) => {
    const last = levels[index];
    if (!last) {
      return [];
    }
    lastCost = last.cost > 0 ? last.time : lastCost;
    const spent = Math.min(last.cost, costs.get(findSpellId(last.event)) ?? 0);
    const amounts = { before: last.amount, spent, after: amount, max };
    return { event, from: last.time, to: time, ...amounts, ...findGift(event), lastCost };
  });
}

/**
 * Joins the steps in which nothing came back with the next one, for a resource that comes back all the time. Its state in
 * the log can be a few seconds old, and then changes at once by all that came back since.
 */
export function joinStaleSteps(steps: readonly ResourceStep[]): ResourceStep[] {
  const joined: ResourceStep[] = [];
  let isStale = false;
  for (const step of steps) {
    const last: ResourceStep | undefined = isStale ? joined.pop() : undefined;
    const whole: ResourceStep = last ? joinSteps(last, step) : step;
    joined.push(whole);
    isStale = showsNothingNew(step) && whole.to - whole.from < MAX_AGE;
  }
  return joined;
}

/** Puts together two steps that come one after the other. There was room in the first one, so it missed nothing. */
function joinSteps(first: ResourceStep, second: ResourceStep): ResourceStep {
  return {
    ...second,
    from: first.from,
    before: first.before,
    spent: first.spent + second.spent,
    given: first.given + second.given,
  };
}

/** What comes again and again shows, even if the rest of the state is old. */
function showsNothingNew(step: ResourceStep): boolean {
  const { event, after, max } = step;
  const ticked = isGift(event) && event.type === 'SPELL_PERIODIC_ENERGIZE' ? event.amount : 0;
  return after < max && gainOf(step) === ticked;
}

/** How much the player got in a step, besides what the event gave. */
export function gainOf({ before, spent, after, given }: ResourceStep): number {
  return after + spent - before - given;
}

function listLevels({ raid, guid }: PlayerRecord, kind: ResourceKind): Level[] {
  const unit = kind === 'rage' ? TENTHS : 1;
  return (raid.states.get(guid) ?? [])
    .filter(({ state }) => RESOURCES.get(state.powerType) === kind && state.maxPower > 0)
    .map((event) => {
      const { power, powerCost, maxPower } = event.state;
      return {
        event,
        time: timeInFight(event, raid.fight),
        amount: (power + powerCost) / unit,
        cost: powerCost / unit,
        max: maxPower / unit,
      };
    });
}

/**
 * Finds what each spell costs the player, by its ID. The log does not know the talents that make a spell cheaper. But
 * its next event shows what is left, sometimes with what the player got since then. So the most that was ever gone is
 * what the spell costs.
 */
function learnCosts(levels: readonly Level[]): Map<number, number> {
  const costs = new Map<number, number>();
  levels.forEach(({ event, amount, cost }, index) => {
    const next = levels[index + 1];
    if (next && cost > 0) {
      const id = findSpellId(event);
      const gone = Math.min(cost, amount - next.amount);
      costs.set(id, Math.max(gone, costs.get(id) ?? 0));
    }
  });
  return costs;
}

function findSpellId(event: StateEvent): number {
  return 'spell' in event ? (event.spell?.id ?? 0) : 0;
}

/** What comes again and again counts as what comes back by itself, because the log leaves out what it could not give. */
function findGift(event: StateEvent): Pick<ResourceStep, 'given' | 'missed'> {
  return isGift(event) && event.type === 'SPELL_ENERGIZE'
    ? { given: event.amount, missed: event.overenergize }
    : { given: 0, missed: 0 };
}

/** Whether a spell gave some of the resource that the state shows. A druid with energy, for example, also gets mana. */
function isGift(event: StateEvent): event is EnergizeEvent {
  return event.kind === 'energize' && event.powerType === event.state.powerType;
}
