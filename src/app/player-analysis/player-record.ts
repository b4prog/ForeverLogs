import type { AuraSpan } from '../combat-log/find-auras';
import type { Cast } from '../combat-log/find-casts';
import type { Spell } from '../combat-log/log-event';
import type { Life } from '../combat-log/track';
import type { Ability, Duration } from './check';
import type { FightRecord } from './fight-record';
import { joinMoments, overlapPeriods, type Period } from './period';
import type { Spec } from './spec';

/** In milliseconds. An enemy that does not attack the player for longer is busy with somebody else. */
const MAX_ATTACK_PAUSE = 6000;

/** What a player did in a fight, as the checks need it. */
export interface PlayerRecord {
  raid: FightRecord;
  guid: string;
  /** How many points the player has in each talent, by its node. */
  talents: ReadonlyMap<number, number>;
  /**
   * What the player cast, with what was not finished. It leaves out what a priest cast as a spirit, because the priest
   * was dead: see `DeathEvent`.
   */
  casts: readonly Cast[];
  /** The auras that the player had. */
  auras: readonly AuraSpan[];
  /** The auras that the player cast, whoever got them. */
  given: readonly AuraSpan[];
  /** When the player was alive. There are several if the player came back to life. */
  lives: readonly Life[];
  /** When the player was alive and could hurt an enemy, in the form of the specialization if it has one. */
  active: readonly Period[];
  /** When enemies also attacked the player with a melee weapon. */
  attacked: readonly Period[];
}

/** Finds what a player did. */
export function recordPlayer(raid: FightRecord, guid: string, spec?: Spec): PlayerRecord {
  const fighting = findFighting(raid, guid, spec);
  const inForm = raid.findBuff(guid, spec?.form);
  const active = inForm.length > 0 ? overlapPeriods(fighting, inForm) : fighting;
  const attacked = joinMoments(raid.attacks.get(guid) ?? [], MAX_ATTACK_PAUSE);
  const talents = raid.infos.get(guid)?.talents ?? [];
  const lives = raid.tracks.get(guid)?.lives ?? [];
  return {
    raid,
    guid,
    talents: new Map(talents.map(({ nodeId, rank }) => [nodeId, rank])),
    casts: raid.casts.filter((each) => each.source?.guid === guid && isAlive(lives, each)),
    auras: raid.auras.filter(({ target }) => target.guid === guid),
    given: raid.auras.filter(({ source }) => source?.guid === guid),
    lives,
    active,
    attacked: overlapPeriods(attacked, active),
  };
}

/** Whether the player was alive at any time of a cast. The log can show only at its end that they are back. */
function isAlive(lives: readonly Life[], { from, time }: Cast): boolean {
  return lives.some(({ start, end }) => from <= end && time >= start);
}

/** Finds when a player was alive and could hurt an enemy. Only somebody who fights in melee has to be next to it. */
export function findFighting(raid: FightRecord, guid: string, spec?: Spec): Period[] {
  const lives = raid.tracks.get(guid)?.lives ?? [];
  const alive = lives.map(({ start, end }) => ({ from: start, to: end }));
  return overlapPeriods(alive, spec?.isMelee ? raid.fightingClose : raid.fighting);
}

/** Leaves out the time without an enemy that a melee weapon could hit. */
export function limitToMelee(record: PlayerRecord): PlayerRecord {
  const { raid, active, attacked } = record;
  return {
    ...record,
    active: overlapPeriods(active, raid.fightingClose),
    attacked: overlapPeriods(attacked, raid.fightingClose),
  };
}

/** Finds the finished casts of an ability, in the order of time. */
export function findUses({ casts }: PlayerRecord, { ids }: Ability): Cast[] {
  return casts.filter(({ spell, isFinished }) => isFinished && ids.includes(spell.id));
}

/**
 * Finds an ability as the log has it: the rank that the player used most, or the highest one that anybody used. Missing
 * if nobody used it.
 */
export function findSpell(record: PlayerRecord, ability: Ability): Spell | undefined {
  const { casts, given, auras, raid } = record;
  const counts = new Map<number, { spell: Spell; count: number }>();
  for (const { spell } of [...casts, ...given, ...auras]) {
    if (ability.ids.includes(spell.id)) {
      counts.set(spell.id, { spell, count: (counts.get(spell.id)?.count ?? 0) + 1 });
    }
  }
  const [most] = [...counts.values()].sort((one, other) => other.count - one.count);
  return most?.spell ?? raid.findSpell(ability);
}

/** Tells how long something takes with the talents of the player, in milliseconds. */
export function measureDuration({ talents }: PlayerRecord, duration: Duration): number {
  const changes = (duration.talents ?? []).map(
    ({ node, seconds }) => seconds[(talents.get(node) ?? 0) - 1] ?? 0,
  );
  return Math.round(1000 * changes.reduce((sum, change) => sum + change, duration.seconds));
}
