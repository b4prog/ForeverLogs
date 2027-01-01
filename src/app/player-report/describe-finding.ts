import { formatDecimal, formatPercentage, formatWhole } from '../fight/format-number';
import { findAbility, findGoal } from '../player-analysis/analyze-player';
import type { Check, CheckKind, Goal } from '../player-analysis/check';
import { type Finding, rate } from '../player-analysis/finding';

/** What a finding tells, in words. */
export interface FindingText {
  /** What it is about, such as the name of a spell. */
  title: string;
  /** What the site measured, such as `Uptime`. Missing if the title tells it. */
  measure?: string;
  /** Such as `62.3% of the time on an enemy`. */
  result: string;
  /** What is good, such as `80% or more`. Missing if that is clear, or if the site does not rate it. */
  goal?: string;
}

/** How the site puts a kind of check into words. */
interface Words<Kind extends CheckKind> {
  /** Missing if the check is about a spell, whose name is the title. */
  title?: (check: Check<Kind>) => string;
  measure?: string;
  result: (finding: Finding, check: Check<Kind>) => string;
  goal?: (goal: Goal, finding: Finding) => string;
}

const LIST = new Intl.ListFormat('en-GB');

/** Where the aura of an `UptimeCheck` was. Nothing for the player, because that is clear. */
const PLACES = { player: '', enemy: ' on an enemy', raid: ' on somebody in the raid' } as const;

/** The names of those slots that `EnchantsCheck` is about. */
const SLOTS: Readonly<Partial<Record<number, string>>> = {
  0: 'head',
  1: 'neck',
  2: 'shoulders',
  4: 'chest',
  6: 'legs',
  7: 'feet',
  8: 'wrists',
  9: 'hands',
  14: 'back',
  15: 'main hand',
  16: 'off hand',
  17: 'ranged weapon',
};

const WORDS: { readonly [Kind in CheckKind]: Words<Kind> } = {
  uptime: {
    measure: 'Uptime',
    result: ({ value }, { on, stacks }) =>
      `${describeTime(value)}${PLACES[on]}${stacks ? ` with ${formatWhole(stacks)} stacks` : ''}`,
    goal: describePart,
  },
  use: {
    measure: 'Uses',
    result: ({ done, possible }) => `${countOf(done, possible)} possible uses`,
    goal: describeCount,
  },
  proc: {
    measure: 'Used in time',
    result: ({ done, possible }) => `${countOf(done, possible)} times`,
    goal: describeCount,
  },
  timing: {
    measure: 'At the right moment',
    result: ({ done, possible }) => `${countOf(done, possible)} casts`,
    goal: describeCount,
  },
  renewal: {
    measure: 'Cast again too early',
    result: ({ done, possible }) => `${countOf(done, possible)} casts`,
    goal: describeCount,
  },
  loss: {
    title: ({ resource }) => `Lost ${resource}`,
    result: describeLoss,
    goal: describePart,
  },
  comboPoints: {
    title: () => 'Lost combo points',
    result: ({ done, possible }) => countOf(done, possible),
    goal: describeCount,
  },
  casting: {
    title: () => 'Time spent casting',
    result: ({ value }) => describeTime(value),
    goal: describePart,
  },
  stoppedCasts: {
    title: () => 'Stopped casts',
    result: ({ done, possible }) => `${countOf(done, possible)} casts`,
    goal: describeCount,
  },
  attacking: {
    title: ({ isShooting }) => (isShooting ? 'Time spent shooting' : 'Time spent attacking'),
    result: ({ value }) => describeTime(value),
    goal: describePart,
  },
  pet: {
    title: () => 'Attacks of the pet',
    result: ({ value }) => describeTime(value),
    goal: describePart,
  },
  overhealing: {
    title: () => 'Overhealing',
    result: ({ value }) => `${formatPercentage(value)} of the healing`,
  },
  mana: {
    title: () => 'Mana at the end',
    result: ({ value }) => `${formatPercentage(value)} left`,
  },
  dead: {
    title: () => 'Staying alive',
    result: ({ value, done = 0, possible = 0 }) => {
      if (done > 0) {
        return `${nameCount(done, 'death')}, dead for ${describeTime(value)}`;
      }
      return possible > 0 ? 'Only died after the raid fell apart' : 'Did not die';
    },
  },
  avoidable: {
    title: () => 'Avoidable damage',
    result: ({ done = 0, damage = 0, average = 0 }) => {
      const own = done > 0 ? `${nameCount(done, 'hit')} and ${formatWhole(damage)} damage` : 'None';
      return `${own}. The average player had ${formatDecimal(average)} hits`;
    },
    goal: ({ good }, { average = 0 }) => {
      const most = Math.floor(good * average);
      return most > 0 ? `${nameCount(most, 'hit')} or fewer` : 'none';
    },
  },
  food: {
    title: () => 'Food',
    result: ({ value }) => (value > 0 ? 'Well fed at the pull' : 'Not well fed at the pull'),
  },
  flask: {
    title: () => 'Flask',
    result: describeDrinks,
  },
  elixirs: {
    title: () => 'Elixirs',
    result: describeDrinks,
  },
  potions: {
    title: () => 'Potions',
    result: ({ done = 0, spells = [] }) =>
      done > 0 ? `${formatWhole(done)} used: ${listNames(spells)}` : 'None',
  },
  enchants: {
    title: () => 'Enchantments',
    result: ({ done, possible, slots, optionalSlots }) =>
      [
        `${countOf(done, possible)} items`,
        ...describeSlots('Missing', slots),
        ...describeSlots('Also possible', optionalSlots),
      ].join('. '),
  },
};

export function describeFinding(finding: Finding): FindingText {
  return describe(finding, finding.check);
}

function describe<Kind extends CheckKind>(
  finding: Finding,
  check: Check<Kind> & { kind: Kind },
): FindingText {
  const { title, measure, result, goal } = WORDS[check.kind];
  return {
    title: title?.(check) ?? finding.spell?.name ?? findAbility(check)?.name ?? '',
    measure,
    result: result(finding, check),
    goal: finding.rating && goal?.(findGoal(check), finding),
  };
}

function describeTime(value: number): string {
  return `${formatPercentage(value)} of the time`;
}

/** Such as `9.1% of the rage, about 412. Changes of stance cost 270 of it`. */
function describeLoss(
  { value, done = 0, losses = [] }: Finding,
  { resource, change }: Check<'loss'>,
): string {
  if (losses.length === 0) {
    return 'None';
  }
  const lost = `${formatPercentage(value)} of the ${resource}, about ${formatWhole(done)}`;
  const changes = losses.filter(({ isChange }) => isChange);
  const cost = changes.reduce((sum, { amount }) => sum + amount, 0);
  return change && cost > 0
    ? `${lost}. Changes of ${change.of} cost ${formatWhole(cost)} of it`
    : lost;
}

/** The goal as a part of the whole, such as `80% or more`. */
function describePart(goal: Goal): string {
  return `${formatWhole(100 * goal.good)}% or ${goal.good < goal.fair ? 'less' : 'more'}`;
}

/** The goal as the last number of times that is still good, such as `13 or more`. */
function describeCount(goal: Goal, { possible = 0 }: Finding): string {
  const isLessBetter = goal.good < goal.fair;
  const count = Math.round(goal.good * possible);
  const isGood = rate(count / possible, goal) === 'good';
  const better = isLessBetter ? count - 1 : count + 1;
  return `${formatWhole(isGood ? count : better)} or ${isLessBetter ? 'fewer' : 'more'}`;
}

function countOf(done = 0, possible = 0): string {
  return `${formatWhole(done)} of ${formatWhole(possible)}`;
}

/** Such as `1 death` or `2 deaths`. */
function nameCount(count: number, one: string): string {
  return `${formatWhole(count)} ${count === 1 ? one : `${one}s`}`;
}

/** The log can miss a flask or an elixir from before the recording. */
function describeDrinks({ spells = [] }: Finding): string {
  return listNames(spells) || 'The log shows none at the pull';
}

/** Such as `Missing: head and back`. Gives nothing if there is no such slot. */
function describeSlots(label: string, slots: readonly number[] = []): string[] {
  const names = slots.flatMap((slot) => SLOTS[slot] ?? []);
  return names.length > 0 ? [`${label}: ${LIST.format(names)}`] : [];
}

/** Several ranks of a spell have the same name. */
function listNames(spells: readonly { name: string }[]): string {
  return LIST.format(new Set(spells.map(({ name }) => name)));
}
