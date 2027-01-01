import type { Occurrence } from '../mechanics/find-occurrences';
import type { Cover, CoverStatus } from './find-covers';

/** As `CoverStatus`, or `partly` if only some of the hits were covered. */
export type StrikeStatus = CoverStatus | 'partly';

/** A single use of an ability, with all of its hits on a player. */
export interface Strike {
  /** When its first hit came, in milliseconds after the pull. */
  time: number;
  covers: readonly Cover[];
  status: StrikeStatus;
}

/** How often a player was protected against an ability. Each use counts once, whatever the number of its hits is. */
export interface StrikeSummary {
  strikes: number;
  counts: Readonly<Record<StrikeStatus, number>>;
  /** All the damage of these hits, as in `Impact.amount`. */
  damage: number;
  /** The part of `damage` that came while the player was `covered`. */
  coveredDamage: number;
}

/**
 * Puts the hits on a player together that come from the same use of an ability. Only the mechanics of a boss tell which
 * hits these are, so any other hit is a use of its own.
 */
export function findStrikes(
  covers: readonly Cover[],
  occurrences: readonly Occurrence[],
  guid: string,
): Strike[] {
  const groups = new Map<string, Cover[]>();
  const uses = nameUses(occurrences, guid);
  for (const cover of covers) {
    const { time, spell, index } = cover.impact;
    const key = uses.get(hitKey(time, spell?.id)) ?? index.toString();
    groups.set(key, [...(groups.get(key) ?? []), cover]);
  }
  return [...groups.values()].map((group) => ({
    time: group[0]?.impact.time ?? 0,
    covers: group,
    status: joinStatus(group.map(({ status }) => status)),
  }));
}

/** Gives each hit on a player the use that it belongs to. */
function nameUses(occurrences: readonly Occurrence[], guid: string): Map<string, string> {
  return new Map(
    occurrences.flatMap(({ hits }, number) =>
      hits
        .filter(({ player }) => player === guid)
        .map(({ time, spell }) => [hitKey(time, spell.id), `use ${number.toString()}`] as const),
    ),
  );
}

function hitKey(time: number, spell: number | undefined): string {
  return [time, spell].join(' ');
}

function joinStatus(all: readonly CoverStatus[]): StrikeStatus {
  const covered = all.filter((status) => status === 'covered').length;
  const others = all.filter((status) => status === 'open' || status === 'unsure').length;
  if (covered > 0) {
    return others > 0 ? 'partly' : 'covered';
  }
  if (all.includes('unsure')) {
    return 'unsure';
  }
  return all.includes('open') ? 'open' : 'avoided';
}

export function summarizeStrikes(strikes: readonly Strike[]): StrikeSummary {
  const counts = { covered: 0, partly: 0, unsure: 0, avoided: 0, open: 0 };
  for (const { status } of strikes) {
    counts[status]++;
  }
  const covers = strikes.flatMap((strike) => strike.covers);
  return {
    strikes: strikes.length,
    counts,
    damage: sumDamage(covers),
    coveredDamage: sumDamage(covers.filter(({ status }) => status === 'covered')),
  };
}

function sumDamage(covers: readonly Cover[]): number {
  return covers.reduce((sum, { impact }) => sum + impact.amount, 0);
}
