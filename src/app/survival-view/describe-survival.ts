import type { AuraEdge, Step } from '../combat-log/find-auras';
import type { MissType } from '../combat-log/log-event';
import type { Defense } from '../defenses/defense';
import { describeEffects } from '../defenses/describe-defense';
import { listDetails } from '../fight/describe-change';
import { formatPercentage, formatWhole } from '../fight/format-number';
import { nameGroup, nameUnit, type Players } from '../fight/group-hits';
import { namePlayer } from '../fight/name-player';
import { formatExactTime, formatTime } from '../fight/time-range';
import { assertNever } from '../shared/assert-never';
import type { ActiveTime } from '../survival-analysis/find-active-time';
import type { HealthStep } from '../survival-analysis/find-health';
import type { Impact, ImpactHealth } from '../survival-analysis/find-impacts';
import type { Influence } from '../survival-analysis/find-influences';
import type { Provider, Recovery } from '../survival-analysis/find-recoveries';
import type { StrikeStatus } from '../survival-analysis/find-strikes';
import type { Use } from '../survival-analysis/find-uses';
import { NO_SPELL } from '../spell-icon/no-spell';

/** What the report says for what the log does not tell. */
export const UNKNOWN = 'Unknown';

const AVOIDED: Readonly<Record<Exclude<MissType, 'ABSORB'>, string>> = {
  BLOCK: 'blocked',
  DEFLECT: 'deflected',
  DODGE: 'dodged',
  EVADE: 'evaded',
  IMMUNE: 'immune',
  MISS: 'missed',
  PARRY: 'parried',
  REFLECT: 'reflected',
  RESIST: 'resisted',
};

/** How well a player was protected, for a table and for a strip. */
export const STATUS_NAMES: Readonly<Record<StrikeStatus, string>> = {
  covered: 'Covered',
  partly: 'Partly covered',
  unsure: 'Not clear',
  avoided: 'Avoided',
  open: 'No protection seen',
};

export function nameAbility(impact: Impact, players: Players): string {
  return nameGroup(impact, 'ability', players).name;
}

export function nameSource(impact: Impact, players: Players): string {
  return nameGroup(impact, 'source', players).name;
}

/** The spell that gives an attack its icon, or `NO_SPELL`. */
export function spellOf({ spell }: Pick<Impact, 'spell'>): number {
  return spell?.id ?? NO_SPELL;
}

/** Such as `1,200 damage`, or `dodged` for an attack without an effect. */
export function describeOutcome({ avoidedBy, amount }: Impact): string {
  return avoidedBy ? AVOIDED[avoidedBy] : `${formatWhole(amount)} damage`;
}

/** What tells more about the damage, such as `300 absorbed`. */
export function listParts(impact: Impact): string[] {
  return [...(impact.crushing ? ['crushing'] : []), ...listDetails(impact)];
}

/** All about the damage, such as `1,200 damage, critical, 300 absorbed`. */
export function describeHit(impact: Impact): string {
  return [describeOutcome(impact), ...listParts(impact)].join(', ');
}

/** Such as `600 healed, 200 overhealing`. */
export function describeRecovery(recovery: Recovery): string {
  return [`${formatWhole(recovery.amount)} healed`, ...listDetails(recovery)].join(', ');
}

/** Such as `1,200 of 5,000 (24.0%)`. Without a maximum that fits, this is only the health. */
export function describeHealth(health: number, max?: number): string {
  return max === undefined
    ? formatWhole(health)
    : `${formatWhole(health)} of ${formatWhole(max)} (${formatPercentage(health / max)})`;
}

/** Such as `1,200 → 300`. */
export function describeChange(health?: ImpactHealth): string {
  return health ? `${formatWhole(health.before)} → ${formatWhole(health.after)}` : UNKNOWN;
}

/** The health at a time. A sign tells that it changed without a line in the log, and is only about right. */
export function describeStep(step?: HealthStep): string {
  const sign = step?.isEstimate ? '≈ ' : '';
  return step ? sign + describeHealth(step.health, step.max) : UNKNOWN;
}

/** Who did something for a player, such as `Ilvara` or `Searing Totem of Ilvara`. */
export function nameProvider({ unit, player }: Provider, players: Players): string {
  if (!unit) {
    return UNKNOWN;
  }
  const { name } = nameUnit(unit, players);
  return player && player !== unit.guid
    ? `${name} of ${namePlayer(players.get(player)?.name)}`
    : name;
}

/**
 * The name of an effect as the log has it. What comes from an item often has another name there than the item, so that
 * one follows.
 */
export function nameEffect(spellName: string, defense?: Defense): string {
  const isFromItem =
    defense && ['item', 'set', 'enchantment', 'consumable'].includes(defense.origin);
  return isFromItem && defense.name !== spellName ? `${spellName} (${defense.name})` : spellName;
}

/** Tells when an effect was active, such as `0:12.500 to 0:27.500`, and how sure that is. */
export function describeTimes({ from, to, start, end, isLostInDeath }: Influence): string {
  return `${describeStart(from, start)} to ${isLostInDeath ? 'the death' : describeEnd(to, end)}`;
}

/** The log never has the start of what was already there at the pull. */
function describeStart(time: number, { index, evidence }: AuraEdge): string {
  if (index < 0) {
    return 'before the pull';
  }
  return evidence === 'observed' ? formatExactTime(time) : `${formatExactTime(time)} at the latest`;
}

function describeEnd(time: number, { evidence }: AuraEdge): string {
  switch (evidence) {
    case 'observed':
      return formatExactTime(time);
    case 'inferred':
      return `${formatExactTime(time)} at the earliest`;
    case 'truncated':
      return 'the end of the fight';
    default:
      return assertNever(evidence);
  }
}

/**
 * Tells what an active effect does. How much a shield can absorb depends on who cast it, and the log has that. The
 * catalog only has it for the highest rank, without any bonus.
 */
export function describeActive({ span, defense }: Influence, time: number): string {
  if (!defense) {
    return '';
  }
  const size = findStep(span.sizes, time);
  const effects = defense.effects.map((effect) =>
    effect.kind === 'absorb' ? { ...effect, points: size ?? effect.points } : effect,
  );
  return describeEffects({ ...defense, effects });
}

/** Tells where the knowledge about an effect comes from. */
export function describeEvidence({ isInLogs, doubt }: Defense): string {
  const evidence = isInLogs ? 'Confirmed in logs' : 'From the data of the game, in no log yet';
  return doubt ? `${evidence}. Not clear: ${doubt}` : evidence;
}

/** Tells who gave an effect, when it was active and how many stacks it had at a time. */
export function describeInfluence(influence: Influence, players: Players, time: number): string {
  const { provider, span } = influence;
  const stacks = findStep(span.stacks, time) ?? 1;
  const hasStacks = span.stacks.some(({ count }) => count > 1);
  return [
    `from ${nameProvider(provider, players)}`,
    describeTimes(influence),
    ...(hasStacks ? [`${formatWhole(stacks)} ${stacks === 1 ? 'stack' : 'stacks'}`] : []),
  ].join(', ');
}

/** What the last of these steps until a time tells. */
function findStep(steps: readonly Step[] | undefined, time: number): number | undefined {
  return steps?.filter((step) => step.time <= time).at(-1)?.count;
}

/** Tells what something without an effect that lasts did, and who used it. */
export function describeUse(use: Use, players: Players): string {
  const what = use.recovery ? describeRecovery(use.recovery) : 'used';
  return `${what}, ${describeUser(use, players)}`;
}

/** Tells who used something, and what the log does not tell about it. */
export function describeUser({ provider, isReachUnknown }: Use, players: Players): string {
  const text = `from ${nameProvider(provider, players)}`;
  return isReachUnknown ? `${text}, and the log does not tell who was in range` : text;
}

/** Such as `38.2%`. */
export function describeShare({ active, alive }: ActiveTime): string {
  return formatPercentage(active / Math.max(1, alive));
}

/** Such as `38.2% of 5:12`. */
export function describeActiveTime(time: ActiveTime): string {
  return `${describeShare(time)} of ${formatTime(time.alive / 1000)}`;
}

/** The status for the middle of a sentence. */
export function describeStatus(status: StrikeStatus): string {
  return STATUS_NAMES[status].toLowerCase();
}
