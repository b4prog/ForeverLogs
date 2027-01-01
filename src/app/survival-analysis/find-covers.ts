import type { Talent } from '../combat-log/log-event';
import type { Defense } from '../defenses/defense';
import { isRiskKind } from '../defenses/describe-defense';
import { type Avoided, findBestFit, findFit, type Fit } from './find-fit';
import type { Impact } from './find-impacts';
import type { Influence } from './find-influences';

/** An influence at the time of a hit, and whether it works against this hit. */
export interface ActiveInfluence {
  influence: Influence;
  fit: Fit;
}

/**
 * How well a player was protected against a hit:
 *
 * - `covered`: something that counts was active and works against it.
 * - `unsure`: something was active that could work against it.
 * - `avoided`: nothing like that was active, but the hit did not reach the player anyway.
 * - `open`: the log shows nothing that counts. The player could still have had what the log never shows.
 */
export type CoverStatus = 'covered' | 'unsure' | 'avoided' | 'open';

/** What protected a player against a hit, or put the player at risk. */
export interface Cover {
  impact: Impact;
  /** All that was active, also what does not work against this hit. */
  active: readonly ActiveInfluence[];
  status: CoverStatus;
}

/** What tells more about the fight than a hit alone. */
export interface CoverContext {
  /** In which ways players avoided each ability, by the ID of its spell. */
  avoided: ReadonlyMap<number, Avoided>;
  /** The talents of each player at the pull, by GUID. */
  talents: ReadonlyMap<string, readonly Talent[]>;
}

const NOTHING: Avoided = new Set();

/**
 * Finds what was active at each hit on a player. Both lists are in the order of the log. What starts and ends in the
 * same millisecond as a hit counts by its place in the log.
 */
export function findCovers(
  impacts: readonly Impact[],
  influences: readonly Influence[],
  context: CoverContext,
): Cover[] {
  const waiting = [...influences].sort((one, other) => one.start.index - other.start.index);
  let active: Influence[] = [];
  let next = 0;
  return impacts.map((impact) => {
    const first = next;
    while ((waiting[next]?.start.index ?? Infinity) < impact.index) {
      next++;
    }
    const known = [...active, ...waiting.slice(first, next)];
    active = known.filter(({ end }) => end.index > impact.index);
    const used = known.filter((shield) => !active.includes(shield) && hasAbsorbed(shield, impact));
    return findCover(impact, [...active, ...used], context);
  });
}

/** The log can have the end of a shield right before the hit that used it up. */
function hasAbsorbed({ span }: Influence, { shields }: Impact): boolean {
  return shields.some(
    ({ shield, source }) => shield.id === span.spell.id && source?.guid === span.source?.guid,
  );
}

function findCover(impact: Impact, influences: readonly Influence[], context: CoverContext): Cover {
  const active = influences
    .filter(({ span }) => !span.isOnEnemy || isFrom(span.target.guid, impact))
    .map((influence) => ({ influence, fit: findInfluenceFit(influence, impact, context) }));
  return { impact, active, status: findStatus(impact, active) };
}

/** An aura of an enemy only matters for the hits of this enemy. */
function isFrom(enemy: string, { source, kind }: Impact): boolean {
  return source ? source.guid === enemy : kind !== 'environment';
}

/** Tells whether an influence works against a hit, if it was active then. */
export function findInfluenceFit(influence: Influence, impact: Impact, context: CoverContext): Fit {
  const { defense, group, span } = influence;
  if (!defense) {
    return 'no';
  }
  if (!span.isOnEnemy && hasAbsorbed(influence, impact)) {
    return 'yes';
  }
  const avoided = context.avoided.get(impact.spell?.id ?? 0) ?? NOTHING;
  const fits = defense.effects
    .filter(({ kind }) => isRiskKind(kind) === (group === 'risk'))
    .map((effect) => findFit(effect, impact, avoided));
  const hasDoubt = defense.doubt !== undefined || (span.isOnEnemy && !impact.source);
  return limitFit(
    findBestFit(fits),
    hasDoubt ? 'unsure' : findTalentFit(influence, defense, context),
  );
}

/** Whether the caster had the talent that the defense needs. */
function findTalentFit({ span }: Influence, { talent }: Defense, { talents }: CoverContext): Fit {
  if (talent === undefined) {
    return 'yes';
  }
  const known = talents.get(span.source?.guid ?? '');
  if (!known) {
    return 'unsure';
  }
  return known.some(({ nodeId }) => nodeId === talent) ? 'yes' : 'no';
}

/** A chain is as strong as its weakest link. */
function limitFit(fit: Fit, limit: Fit): Fit {
  if (fit === 'no' || limit === 'no') {
    return 'no';
  }
  return limit === 'yes' ? fit : limit;
}

/**
 * Whether the report counts it as protection against a hit. Stances, long buffs and what the raid keeps on a boss do
 * not count, because they are nearly always there and would hide when the player had nothing else.
 */
export function isCounted({ group, defense }: Pick<Influence, 'group' | 'defense'>): boolean {
  if (!defense || group === 'risk' || group === 'other') {
    return false;
  }
  const { activation } = defense;
  const isOnPurpose =
    activation === 'cooldown' || activation === 'rotation' || activation === 'use';
  return isOnPurpose || (activation === 'proc' && group !== 'attacker');
}

function findStatus({ avoidedBy }: Impact, active: readonly ActiveInfluence[]): CoverStatus {
  const fit = findBestFit(
    active.filter(({ influence }) => isCounted(influence)).map(({ fit: own }) => own),
  );
  if (fit === 'yes') {
    return 'covered';
  }
  if (fit === 'unsure') {
    return 'unsure';
  }
  return avoidedBy ? 'avoided' : 'open';
}
