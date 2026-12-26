import type { Fight } from '../combat-log/fight';
import { findDamageByEnemy, findDamageDone } from '../combat-log/find-damage';
import { findHealing } from '../combat-log/find-healing';
import type { Hit } from '../combat-log/hit';
import { isPlayer } from '../combat-log/unit';
import { collect, type GroupName, nameGroup } from '../fight/group-hits';
import { countUntil } from '../shared/count-until';

/** What a player or a boss is there for: a healer heals, and everybody else does damage. */
export interface Output {
  kind: 'Damage' | 'Healing';
  /** Has what pets and other creatures did for the unit too. */
  hits: Hit[];
}

/** What an ability did from the pull to some time. */
export interface AbilityOutput extends GroupName {
  amount: number;
  /** The part of all the abilities together, from 0 to 1. */
  share: number;
  perSecond: number;
}

/** What a unit did from the pull to some time. */
export interface OutputSoFar {
  amount: number;
  perSecond: number;
  /** Those that did something, with the most important one first. */
  abilities: AbilityOutput[];
}

/** How much an ability did in all, after each of its hits. */
interface Step {
  /** In milliseconds after the pull. */
  time: number;
  amount: number;
}

/**
 * Finds what a player or a boss did in the whole fight.
 *
 * The log does not tell who is a healer. It is whoever healed more than they hurt, which is clear for each
 * player in real logs: the healing is either less than 40% or more than 70% of both together.
 */
export function findOutput(fight: Fight, guid: string): Output {
  if (!isPlayer(guid)) {
    return { kind: 'Damage', hits: findDamageByEnemy(fight, guid) };
  }
  const damage = findDamageDone(fight).filter(({ player }) => player === guid);
  const healing = findHealing(fight).filter(({ player }) => player === guid);
  return addAmounts(healing) > addAmounts(damage)
    ? { kind: 'Healing', hits: healing }
    : { kind: 'Damage', hits: damage };
}

/** Adds up by ability what a unit did until any time of a fight. */
export class OutputTally {
  private readonly abilities: readonly { name: GroupName; steps: Step[] }[];

  constructor(hits: readonly Hit[]) {
    const sorted = [...hits].sort((hit, other) => hit.time - other.time);
    this.abilities = collect(sorted, (hit) => nameGroup(hit, 'ability', new Map())).map(
      ({ name, things }) => ({ name, steps: addUp(things) }),
    );
  }

  /** The time is in milliseconds after the pull. */
  until(time: number): OutputSoFar {
    // As for a whole fight, which takes at least a second: see `measureFight`.
    const seconds = Math.max(1, time / 1000);
    const abilities = this.abilities
      .map(({ name, steps }) => ({ ...name, amount: findAmount(steps, time) }))
      .filter(({ amount }) => amount > 0)
      .sort((ability, other) => other.amount - ability.amount);
    const amount = addAmounts(abilities);
    return {
      amount,
      perSecond: amount / seconds,
      abilities: abilities.map((ability) => ({
        ...ability,
        share: ability.amount / amount,
        perSecond: ability.amount / seconds,
      })),
    };
  }
}

function addAmounts(things: readonly { amount: number }[]): number {
  return things.reduce((sum, { amount }) => sum + amount, 0);
}

function addUp(hits: readonly Hit[]): Step[] {
  let sum = 0;
  return hits.map(({ time, amount }) => {
    sum += amount;
    return { time, amount: sum };
  });
}

function findAmount(steps: readonly Step[], time: number): number {
  return steps[countUntil(steps, time, (step) => step.time) - 1]?.amount ?? 0;
}
