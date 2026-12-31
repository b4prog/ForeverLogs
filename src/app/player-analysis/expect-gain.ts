import type { StateEvent } from '../combat-log/log-event';
import type { Ability, LossCheck } from './check';
import { measurePeriods, overlapPeriods, type Period, removePeriods } from './period';
import type { PlayerRecord } from './player-record';
import { gainOf, type ResourceStep } from './resource-step';

/** This much comes back all the time. Adrenaline Rush doubles it, but for too short a time to matter. */
const ENERGY_PER_SECOND = 10;

/** In milliseconds. Much less mana comes back for this long after a cast that costs some. */
const SLOW_TIME = 5000;

/** Mana comes back many times as fast with these, also while the player casts. With Evocation. */
const INNERVATE: Ability = { name: 'Innervate', hasOtherNames: true, ids: [29166, 12051] };

/** In milliseconds. What came back in a shorter time does not tell how fast it does. */
const MIN_MEASURE = 3000;

/** In parts of the bar for each second. If more mana came back, it did not do so by itself: a boss can give it. */
const MAX_SPEED = 0.1;

/** Tells how much a player should have got in a step, besides what the event gave, if there had been room for it. */
export type Expectation = (step: ResourceStep) => number;

/** Learns that from all steps of a player in a try. Gives nothing if they do not tell enough. */
type Learn = (steps: readonly ResourceStep[], record: PlayerRecord) => Expectation | undefined;

export const EXPECTATIONS: Readonly<Record<LossCheck['resource'], Learn>> = {
  mana: expectMana,
  rage: expectRage,
  energy:
    () =>
    ({ from, to }) =>
      (ENERGY_PER_SECOND * (to - from)) / 1000,
};

/** For how long mana came back slowly, as usual and fast, in milliseconds. */
type Paces = Record<'slow' | 'usual' | 'fast', number>;

/**
 * Mana comes back by itself. How fast depends on the equipment and on the buffs, so this measures it while there was
 * room. What a cast really cost is not certain, so a step that starts with one only counts if there is nothing else.
 */
function expectMana(
  steps: readonly ResourceStep[],
  { raid, guid }: PlayerRecord,
): Expectation | undefined {
  const boosts = raid.findBuff(guid, INNERVATE);
  const known = steps.filter(hadRoom);
  const even = known.filter(isEven);
  const free = even.filter(({ from, lastCost }) => lastCost < from);
  const measure = (pace: keyof Paces, list: readonly ResourceStep[]) =>
    measureSpeed(list.filter((step) => findPaces(step, boosts)[pace] === step.to - step.from));
  const slow = measure('slow', free) ?? measure('slow', even);
  const usual = measure('usual', free) ?? slow;
  if (usual === undefined) {
    return undefined;
  }
  const fast = measure('fast', known) ?? usual;
  return (step) => {
    const paces = findPaces(step, boosts);
    return (slow ?? 0) * paces.slow + usual * paces.usual + fast * paces.fast;
  };
}

function findPaces(step: ResourceStep, boosts: readonly Period[]): Paces {
  const { from, to, lastCost } = step;
  const others = removePeriods([{ from, to }], boosts);
  const slow = measurePeriods(overlapPeriods(others, [{ from, to: lastCost + SLOW_TIME }]));
  const usual = measurePeriods(others) - slow;
  return { slow, usual, fast: to - from - slow - usual };
}

/** Whether the mana can have come back by itself. The log can show at once what came in a few seconds. */
function isEven(step: ResourceStep): boolean {
  const seconds = Math.max(1, (step.to - step.from) / 1000);
  return gainOf(step) <= MAX_SPEED * step.max * seconds;
}

/** Tells how much came back in a millisecond. */
function measureSpeed(steps: readonly ResourceStep[]): number | undefined {
  const time = steps.reduce((sum, { from, to }) => sum + to - from, 0);
  return time < MIN_MEASURE ? undefined : steps.reduce((sum, step) => sum + gainOf(step), 0) / time;
}

/**
 * Rage only comes with what happens. How much depends on the weapon, on the talents and on the enemy, so this takes what
 * the player got on average for something like that while there was room. An attack that the enemy dodged gives a part of
 * its cost back, so a step that starts with a cast that cost some only counts if there is nothing else.
 */
function expectRage(steps: readonly ResourceStep[]): Expectation {
  const known = steps.filter(hadRoom);
  const free = learnRage(known.filter(({ from, lastCost }) => lastCost < from));
  const all = learnRage(known);
  return ({ event }) => {
    const { kind, weight } = findRageSource(event);
    return (free.get(kind) ?? all.get(kind) ?? 0) * weight;
  };
}

/** Tells how much rage each kind of event gave on average, for a weight of one. */
function learnRage(steps: readonly ResourceStep[]): Map<RageSource['kind'], number> {
  const sums = new Map<RageSource['kind'], { gain: number; total: number }>();
  for (const step of steps) {
    const { kind, weight } = findRageSource(step.event);
    const { gain, total } = sums.get(kind) ?? { gain: 0, total: 0 };
    sums.set(kind, { gain: gain + gainOf(step), total: total + weight });
  }
  const known = [...sums].filter(([, { total }]) => total > 0);
  return new Map(known.map(([kind, { gain, total }]) => [kind, gain / total]));
}

interface RageSource {
  kind: 'swing' | 'injury' | 'other';
  /** How much rage it gives, compared with others of its kind. */
  weight: number;
}

/**
 * A swing always gives the same, whatever its damage is, and twice as much if it is critical. An injury gives more if it
 * is worse.
 */
function findRageSource(event: StateEvent): RageSource {
  if (event.type === 'SWING_DAMAGE') {
    return { kind: 'swing', weight: event.critical ? 2 : 1 };
  }
  // The log has the state of the player for any other damage only if the player took it.
  if (event.kind === 'damage' || event.kind === 'damageLanded') {
    return { kind: 'injury', weight: event.amount + event.absorbed };
  }
  return { kind: 'other', weight: 1 };
}

/** Whether nothing got lost in a step, neither because the bar was full nor for any other reason. */
function hadRoom(step: ResourceStep): boolean {
  return step.after < step.max && gainOf(step) >= 0;
}
