import type { HealthChange } from '../combat-log/find-deaths';
import { listDetails, nameCause } from '../fight/describe-change';
import { formatChange, formatWhole } from '../fight/format-number';
import { nameUnit, type Players } from '../fight/group-hits';
import { assertNever } from '../shared/assert-never';
import { NO_SPELL } from '../spell-icon/no-spell';
import type { Cover } from '../survival-analysis/find-covers';
import type { Impact, ImpactHealth } from '../survival-analysis/find-impacts';
import type { AuraMoment, Moment } from '../survival-analysis/find-moments';
import {
  describeHealth,
  describeOutcome,
  describeStatus,
  describeUser,
  listParts,
  nameAbility,
  nameEffect,
  nameProvider,
  nameSource,
  spellOf,
} from './describe-survival';

/** What the list says about a moment. */
export interface MomentTexts {
  /** In milliseconds after the pull. */
  time: number;
  /** Tells the rows apart. */
  id: string;
  spellId: number;
  /** The name of what happened, such as of the ability. */
  title: string;
  /** What else belongs to it, such as who did it. */
  detail: string;
  /** What the health changed by, or what else happened, such as `ends`. */
  change: string;
  trend?: 'loss' | 'gain';
  /** The health after it. Empty if the log does not tell. */
  health: string;
  /** The attack that the row opens. Missing for everything else. */
  cover?: Cover;
  isDeath?: true;
}

const CHANGES: Readonly<Record<AuraMoment['change'], string>> = {
  start: 'starts',
  renewal: 'renewed',
  stacks: 'changes',
  end: 'ends',
};

type Texts = Omit<MomentTexts, 'time' | 'id'>;

/** Puts moments into words, in their order. What a player lost in a death has a single row. */
export function describeMoments(moments: readonly Moment[], players: Players): MomentTexts[] {
  const rows: MomentTexts[] = [];
  let lost: AuraMoment[] = [];
  for (const moment of moments) {
    if (moment.kind === 'aura' && moment.isLostInDeath) {
      lost.push(moment);
    } else {
      if (moment.kind === 'death' && lost.length > 0) {
        rows.push(describeLost(lost));
        lost = [];
      }
      rows.push({ ...placeOf(moment), ...describeMoment(moment, players) });
    }
  }
  return lost.length > 0 ? [...rows, describeLost(lost)] : rows;
}

/** Two rows can come from the same event, such as the hit that proves that a player is alive again. */
function placeOf({ kind, time, index }: Moment): Pick<MomentTexts, 'time' | 'id'> {
  return { time, id: `${index.toString()} ${kind}` };
}

function describeLost(moments: readonly AuraMoment[]): MomentTexts {
  const [first] = moments;
  const names = moments.map(({ spell, defense }) => nameEffect(spell.name, defense));
  return {
    time: first?.time ?? 0,
    id: `${(first?.index ?? 0).toString()} lost`,
    spellId: NO_SPELL,
    title: names.length === 1 ? '1 effect lost' : `${formatWhole(names.length)} effects lost`,
    detail: [...new Set(names)].join(', '),
    change: '',
    health: '',
  };
}

function describeMoment(moment: Moment, players: Players): Texts {
  switch (moment.kind) {
    case 'impact':
      return describeImpact(moment.cover, players);
    case 'recovery': {
      const { spell, provider, amount, health } = moment.recovery;
      const details = [`from ${nameProvider(provider, players)}`, ...listDetails(moment.recovery)];
      return {
        spellId: spell.id,
        title: spell.name,
        detail: details.join(', '),
        change: formatChange(amount),
        trend: 'gain',
        health: nameHealth(health),
      };
    }
    case 'aura':
      return describeAura(moment, players);
    case 'dispel':
      return {
        spellId: moment.removed.id,
        title: moment.removed.name,
        detail: `removed by ${moment.spell.name} from ${nameProvider(moment.provider, players)}`,
        change: 'removed',
        health: '',
      };
    case 'use': {
      const { spell, defense } = moment.use;
      const title = nameEffect(spell.name, defense);
      const detail = describeUser(moment.use, players);
      return { spellId: spell.id, title, detail, change: 'used', health: '' };
    }
    case 'loss': {
      const { before, after } = moment.loss;
      return {
        spellId: NO_SPELL,
        title: 'Unknown loss',
        detail: 'the log has no event for it',
        change: formatChange(after - before),
        trend: 'loss',
        health: formatWhole(after),
      };
    }
    case 'death':
      return {
        spellId: NO_SPELL,
        title: 'Death',
        detail: nameBlow(moment.death.killingBlow, players),
        change: '',
        health: '',
        isDeath: true,
      };
    case 'offer': {
      const { spell, source } = moment.offer;
      const detail = `from ${nameUnit(source, players).name}, which is not a return yet`;
      return { spellId: spell.id, title: spell.name, detail, change: 'offered', health: '' };
    }
    case 'return':
      return {
        spellId: NO_SPELL,
        title: 'Alive again',
        detail: 'at the latest, because this is the first event that shows some health',
        change: '',
        health: '',
      };
    default:
      return assertNever(moment);
  }
}

function nameBlow(blow: HealthChange, players: Players): string {
  switch (blow.kind) {
    case 'unknown':
      return 'unknown cause';
    case 'instakill':
      return `killed at once by ${nameCause(blow, players)}`;
    case 'damage':
    case 'healing':
      return `by ${nameCause(blow, players)}`;
    default:
      return assertNever(blow.kind);
  }
}

function describeImpact(cover: Cover, players: Players): Texts {
  const { impact, status } = cover;
  const lost = impact.amount - impact.absorbed;
  const details = [
    impact.source ? `from ${nameSource(impact, players)}` : 'from an unknown source',
    ...listAbsorbed(impact),
    ...listParts({ ...impact, absorbed: 0 }),
    describeStatus(status),
  ];
  return {
    spellId: spellOf(impact),
    title: nameAbility(impact, players),
    detail: details.join(', '),
    change: impact.avoidedBy ? describeOutcome(impact) : formatChange(-lost),
    trend: lost > 0 ? 'loss' : undefined,
    health: nameHealth(impact.health),
    cover,
  };
}

/** Such as `300 absorbed by Power Word: Shield`. What moved to another player has no shield. */
function listAbsorbed({ absorbed, shields }: Impact): string[] {
  const rest = shields.reduce((left, { amount }) => left - amount, absorbed);
  return [
    ...shields.map(({ shield, amount }) => `${formatWhole(amount)} absorbed by ${shield.name}`),
    ...(rest > 0 ? [`${formatWhole(rest)} absorbed`] : []),
  ];
}

function describeAura(moment: AuraMoment, players: Players): Texts {
  const { spell, defense, provider, change, stacks, absorb, enemy } = moment;
  const details = [
    `from ${nameProvider(provider, players)}`,
    ...(enemy ? [`on ${nameUnit(enemy, players).name}`] : []),
    ...(absorb ? [`${formatWhole(absorb)} left to absorb`] : []),
  ];
  return {
    spellId: spell.id,
    title: nameEffect(spell.name, defense),
    detail: details.join(', '),
    change: change === 'stacks' ? nameStacks(stacks) : CHANGES[change],
    health: '',
  };
}

function nameStacks(stacks = 0): string {
  return stacks === 1 ? '1 stack' : `${formatWhole(stacks)} stacks`;
}

function nameHealth(health?: ImpactHealth): string {
  return health ? describeHealth(health.after, health.max) : '';
}
