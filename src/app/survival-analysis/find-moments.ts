import type { Fight } from '../combat-log/fight';
import type { Death } from '../combat-log/find-deaths';
import type { Instant } from '../combat-log/hit';
import type { AuraEvent, Spell, Unit } from '../combat-log/log-event';
import type { Defense } from '../defenses/defense';
import type { DefenseIndex } from '../defenses/defenses';
import type { Cover } from './find-covers';
import type { HealthLoss } from './find-health';
import {
  findGroup,
  findPlayerDefense,
  type Influence,
  type InfluenceGroup,
} from './find-influences';
import { findOffers, type Offer, type PlayerLife } from './find-lives';
import { findProvider, type Provider, type Recovery } from './find-recoveries';
import type { Use } from './find-uses';
import type { PlayerEvent } from './player-events';
import type { PlayerSurvival } from './survival-record';

/** What happened to an aura: see the types of `AuraEvent`. */
export type AuraChange = 'start' | 'renewal' | 'stacks' | 'end';

/** An aura of the player, or of an enemy that attacked the player, changed. */
export interface AuraMoment extends Instant {
  kind: 'aura';
  change: AuraChange;
  spell: Spell;
  provider: Provider;
  group: InfluenceGroup;
  defense?: Defense;
  /** The number of stacks or charges from now on. Missing if they did not change. */
  stacks?: number;
  /** What a shield can still absorb. Missing for anything else. */
  absorb?: number;
  /** The enemy that has it. Missing for an aura of the player. */
  enemy?: Unit;
  /** Whether it ended because the player died. */
  isLostInDeath: boolean;
}

/** Something that happened to a player. */
export type Moment =
  | (Instant & { kind: 'impact'; cover: Cover })
  | (Instant & { kind: 'recovery'; recovery: Recovery; defense?: Defense })
  | AuraMoment
  | (Instant & { kind: 'dispel'; spell: Spell; removed: Spell; provider: Provider })
  | (Instant & { kind: 'use'; use: Use })
  | (Instant & { kind: 'loss'; loss: HealthLoss })
  | (Instant & { kind: 'death'; death: Death })
  | (Instant & { kind: 'offer'; offer: Offer })
  | (Instant & { kind: 'return'; life: PlayerLife });

const CHANGES: Readonly<Record<AuraEvent['type'], AuraChange>> = {
  SPELL_AURA_APPLIED: 'start',
  SPELL_AURA_REFRESH: 'renewal',
  SPELL_AURA_APPLIED_DOSE: 'stacks',
  SPELL_AURA_REMOVED_DOSE: 'stacks',
  SPELL_AURA_REMOVED: 'end',
};

/** In milliseconds. The log has the offer of a second life right after the cast that makes it. */
const MAX_OFFER_GAP = 500;

/** Lists all that happened to a player, in the order of the log. */
export function findMoments(
  fight: Fight,
  survival: PlayerSurvival,
  defenses: DefenseIndex,
): Moment[] {
  const { guid, covers, recoveries, uses, losses, deaths, lives, influences } = survival;
  const events = survival.events.filter(({ event }) => event.time <= fight.endTime);
  const offers = findOffers(events);
  const lost = new Set(
    influences.filter(({ isLostInDeath }) => isLostInDeath).map(({ span }) => span.end.index),
  );
  // The sort below keeps this order for the same event. What an event shows happened before it, such as a loss.
  const moments: Moment[] = [
    ...lives.slice(1).map((life) => ({ kind: 'return' as const, ...placeOf(life.from), life })),
    ...losses.map((loss) => ({ kind: 'loss' as const, ...placeOf(loss), loss })),
    ...covers.map((cover) => ({ kind: 'impact' as const, ...placeOf(cover.impact), cover })),
    ...recoveries.map((recovery) => ({
      kind: 'recovery' as const,
      ...placeOf(recovery),
      recovery,
      defense: defenses.heals.get(recovery.spell.id),
    })),
    ...findAuraMoments(fight, guid, events, defenses, lost),
    ...influences.filter(({ span }) => span.isOnEnemy).flatMap(readEnemyAura),
    ...findDispels(fight, guid, events),
    ...uses
      .filter((use) => !use.recovery && !offers.some((offer) => isOffered(use, offer)))
      .map((use) => ({ kind: 'use' as const, ...placeOf(use), use })),
    ...deaths.map((death) => ({ kind: 'death' as const, ...placeOf(death), death })),
    ...offers.map((offer) => ({ kind: 'offer' as const, ...placeOf(offer), offer })),
  ];
  return moments.sort((one, other) => one.index - other.index);
}

function placeOf({ time, index }: Instant): Instant {
  return { time, index };
}

/** Whether a cast only made this offer, which already tells all of it. */
function isOffered(use: Use, offer: Offer): boolean {
  const gap = offer.time - use.time;
  return use.spell.id === offer.spell.id && 0 <= gap && gap <= MAX_OFFER_GAP;
}

/** Lists the changes of the auras of the player, with those that the catalog does not have. */
function findAuraMoments(
  fight: Fight,
  guid: string,
  events: readonly PlayerEvent[],
  defenses: DefenseIndex,
  lost: ReadonlySet<number>,
): AuraMoment[] {
  const moments = events.flatMap(({ event, time, index }): AuraMoment[] => {
    if (event.kind !== 'aura' || event.target.guid !== guid) {
      return [];
    }
    const { spell, stacks, absorb } = event;
    const defense = findPlayerDefense(defenses, spell.id);
    const provider = findProvider(fight, event.source);
    const group = findGroup(defense, provider, guid);
    const change = { kind: 'aura' as const, change: CHANGES[event.type], stacks, absorb };
    return [
      { ...change, time, index, spell, provider, group, defense, isLostInDeath: lost.has(index) },
    ];
  });
  // A cast that adds a stack can also have an event for the renewal.
  const stacked = new Set(moments.filter(({ change }) => change === 'stacks').map(nameChange));
  return moments.filter(
    (moment) => moment.change !== 'renewal' || !stacked.has(nameChange(moment)),
  );
}

function nameChange({ time, spell }: AuraMoment): string {
  return [time, spell.id].join(' ');
}

/** Lists the changes of an aura of an enemy. An enemy that was out of sight has some of them without an event. */
function readEnemyAura({ span, defense, group, provider }: Influence): AuraMoment[] {
  const { spell, target: enemy, from, to, start, end, stacks } = span;
  const moment = { kind: 'aura' as const, spell, provider, group, defense, enemy };
  const edges = [
    { change: 'start' as const, time: from, edge: start },
    { change: 'end' as const, time: to, edge: end },
  ];
  return [
    ...edges
      .filter(({ edge }) => edge.evidence === 'observed')
      .map(({ change, time, edge }) => ({
        ...{ ...moment, change, time, index: edge.index, isLostInDeath: false },
      })),
    ...stacks.slice(1).map(({ time, index, count }) => ({
      ...{ ...moment, change: 'stacks' as const, time, index, stacks: count },
      isLostInDeath: false,
    })),
  ];
}

function findDispels(fight: Fight, guid: string, events: readonly PlayerEvent[]): Moment[] {
  return events.flatMap(({ event, time, index }) => {
    if (event.kind !== 'dispel' || event.target.guid !== guid) {
      return [];
    }
    const { spell, removedAura: removed, source } = event;
    return {
      kind: 'dispel' as const,
      time,
      index,
      spell,
      removed,
      provider: findProvider(fight, source),
    };
  });
}
