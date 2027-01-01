import type { Fight } from '../combat-log/fight';
import type { AuraEdge, AuraSpan } from '../combat-log/find-auras';
import type { Death } from '../combat-log/find-deaths';
import type { Defense, Origin } from '../defenses/defense';
import type { DefenseIndex } from '../defenses/defenses';
import { isRisk } from '../defenses/describe-defense';
import type { Period } from '../player-analysis/period';
import type { PlayerLife } from './find-lives';
import { findProvider, type Provider } from './find-recoveries';

/**
 * Where the report shows an aura. Whether it is `personal` or `external` depends on who cast it, and not on the spell.
 * `other` is what the catalog does not have.
 */
export type InfluenceGroup =
  'personal' | 'external' | 'raid' | 'item' | 'consumable' | 'attacker' | 'risk' | 'other';

/**
 * A time in which an aura could change what a player survives. It is an aura of the player, or one of an enemy that
 * attacked the player.
 */
export interface Influence extends Period {
  span: AuraSpan;
  /** Missing if the catalog does not have the aura. */
  defense?: Defense;
  group: InfluenceGroup;
  /** Who cast it. */
  provider: Provider;
  /** As in `AuraSpan`, but within a single life of the player. */
  start: AuraEdge;
  end: AuraEdge;
  /** Whether it ended because the player died. */
  isLostInDeath: boolean;
}

type Cut = Pick<Influence, 'from' | 'to' | 'start' | 'end' | 'isLostInDeath'>;

/**
 * In milliseconds. When a player dies, the log has the end of the auras right before the hit that killed, and not after
 * the death. So what ended that shortly before a deadly hit was still there when it came.
 */
const DEATH_MARGIN = 20;

/** Where the report shows what does not come from a spell of a player. */
const GROUPS: Readonly<Partial<Record<Origin, InfluenceGroup>>> = {
  consumable: 'consumable',
  item: 'item',
  set: 'item',
  enchantment: 'item',
  enemy: 'risk',
};

/**
 * Finds the auras of a player. A death ends them, unless a later event or the catalog tells that the player kept one.
 * Then each life has its own part of it.
 */
export function findPlayerInfluences(
  fight: Fight,
  guid: string,
  auras: readonly AuraSpan[],
  lives: readonly PlayerLife[],
  index: DefenseIndex,
): Influence[] {
  return auras.flatMap((span) => {
    const defense = findPlayerDefense(index, span.spell.id);
    const provider = findProvider(fight, span.source);
    const group = findGroup(defense, provider, guid);
    return lives.flatMap((life, number) => {
      const isNew = span.start.index > (lives[number - 1]?.to.index ?? -Infinity);
      const isThere = span.start.index < life.to.index && span.end.index > life.from.index;
      const isKept = isNew || defense?.isDeathproof === true || hasProof(span, life);
      return isThere && isKept
        ? { span, defense, group, provider, ...cutToLife(fight, span, life) }
        : [];
    });
  });
}

/**
 * Finds what the catalog knows about an aura of a player. What protects by weakening an enemy does nothing for a player
 * who has it, such as one whom a boss controls.
 */
export function findPlayerDefense({ auras }: DefenseIndex, spellId: number): Defense | undefined {
  const known = auras.get(spellId);
  return known?.scope === 'attacker' ? undefined : known;
}

/** Finds what the auras of enemies mean for the players whom they attack. */
export function findEnemyInfluences(
  fight: Fight,
  auras: readonly AuraSpan[],
  index: DefenseIndex,
): Influence[] {
  return auras.map((span) => {
    const { from, to, start, end } = span;
    const known = index.auras.get(span.spell.id);
    const defense = known?.scope === 'attacker' ? known : undefined;
    const provider = findProvider(fight, span.source);
    const group = findEnemyGroup(defense);
    return { span, defense, group, provider, from, to, start, end, isLostInDeath: false };
  });
}

function findEnemyGroup(defense: Defense | undefined): InfluenceGroup {
  if (!defense) {
    return 'other';
  }
  return isRisk(defense) ? 'risk' : 'attacker';
}

/** Finds the group of what a player got from somebody, or from themselves. */
export function findGroup(
  defense: Defense | undefined,
  provider: Provider,
  guid: string,
): InfluenceGroup {
  if (!defense) {
    return 'other';
  }
  if (isRisk(defense)) {
    return 'risk';
  }
  return GROUPS[defense.origin] ?? groupByProvider(defense, provider, guid);
}

function groupByProvider(
  { scope }: Defense,
  { unit, player }: Provider,
  guid: string,
): InfluenceGroup {
  if (scope === 'group') {
    return 'raid';
  }
  const isOwn = unit ? player === guid : scope === 'self';
  return isOwn ? 'personal' : 'external';
}

/** Whether an event of this life tells that the player still had an aura of an earlier one. */
function hasProof({ renewals, stacks, end }: AuraSpan, { from, to }: PlayerLife): boolean {
  const isInLife = (time: number) => time > from.time && time <= to.time;
  const isChanged = renewals.some(isInLife) || stacks.some(({ time }) => isInLife(time));
  return isChanged || (end.evidence === 'observed' && end.index > from.index);
}

function cutToLife(fight: Fight, span: AuraSpan, { from: birth, death }: PlayerLife): Cut {
  const isOlder = span.start.index < birth.index;
  // The first event of a life can be a hit, and what the player already had then works against it.
  const { from, start } = isOlder
    ? { from: birth.time, start: { index: birth.index - 1, evidence: 'inferred' as const } }
    : span;
  if (!death || !isLost(fight, span, death)) {
    return { from, to: span.to, start, end: span.end, isLostInDeath: false };
  }
  const evidence = span.end.index < death.index ? span.end.evidence : 'inferred';
  return {
    from,
    to: death.time,
    start,
    end: { index: death.index, evidence },
    isLostInDeath: true,
  };
}

/**
 * Whether the player had an aura until the death. This is not the case for a shield with nothing left to absorb. If the
 * log does not know the hit that killed, its place is that of the death.
 */
function isLost({ events }: Fight, { to, end }: AuraSpan, { killingBlow: blow }: Death): boolean {
  const last = events[end.index];
  const isUsedUp = last?.kind === 'aura' && last.absorb === 0;
  return end.index > blow.index || (blow.time - to <= DEATH_MARGIN && !isUsedUp);
}
