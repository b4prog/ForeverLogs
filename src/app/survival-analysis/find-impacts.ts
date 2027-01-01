import type { Fight } from '../combat-log/fight';
import { isDamageTaken, readDamage } from '../combat-log/find-damage';
import { type Death, findHealthBefore } from '../combat-log/find-deaths';
import type { Hit, Instant } from '../combat-log/hit';
import type {
  AbsorbEvent,
  DamageEvent,
  DamageLandedEvent,
  LogEvent,
  MissEvent,
  MissType,
  Spell,
  Unit,
} from '../combat-log/log-event';
import { PHYSICAL } from '../combat-log/school';
import { isFriendly } from '../combat-log/unit';
import type { PlayerEvent } from './player-events';

/**
 * How an attack comes: as a blow or a shot of a weapon, as a spell or a special attack, as a tick of something that goes
 * on, or from an aura that hurts who attacks. `shared` is the part of a hit on somebody else.
 */
export type AttackKind =
  'blow' | 'shot' | 'spell' | 'tick' | 'reflected' | 'shared' | 'environment';

/** What a shield absorbed of an attack. */
export interface ShieldPart {
  shield: Spell;
  /** Who gave the shield to the player. */
  source?: Unit;
  amount: number;
}

/** The health before and after an attack. */
export interface ImpactHealth {
  before: number;
  after: number;
  /** As in `HealthSample`. */
  max?: number;
}

/** An attack that reached a player, or that the player avoided. */
export interface Impact
  extends Instant, Pick<Hit, 'source' | 'spell' | 'environment' | 'critical'> {
  kind: AttackKind;
  /** Bits, as in `Spell`. */
  school: number;
  /** Why it did nothing. Missing if it hit, also if shields absorbed all of it. */
  avoidedBy?: Exclude<MissType, 'ABSORB'>;
  /** The damage as in `Hit`: with what shields absorbed and with the overkill. */
  amount: number;
  /** The part of `amount` that shields absorbed, or that moved to somebody else. */
  absorbed: number;
  /** The part of `amount` that exceeded the health of the player. */
  overkill: number;
  /** What a shield in the hand blocked, on top of `amount`. */
  blocked: number;
  /** As `blocked`. */
  resisted: number;
  /** A much harder blow of an enemy with a higher level. */
  crushing: boolean;
  /** What each shield absorbed. The rest of `absorbed` moved to somebody else, as with Blessing of Sacrifice. */
  shields: readonly ShieldPart[];
  /** Missing if the log does not tell, such as when shields absorbed all of it. */
  health?: ImpactHealth;
  /** Whether it killed the player. */
  isDeadly: boolean;
  /** Whether it came after the end of the fight, as some killing blows do. No sum of the site has these. */
  isAfterEnd: boolean;
}

type Attack = DamageEvent | DamageLandedEvent | MissEvent;

const KINDS: Readonly<Record<Attack['type'], AttackKind>> = {
  SWING_DAMAGE: 'blow',
  SWING_DAMAGE_LANDED: 'blow',
  SWING_MISSED: 'blow',
  RANGE_DAMAGE: 'shot',
  RANGE_MISSED: 'shot',
  SPELL_DAMAGE: 'spell',
  SPELL_MISSED: 'spell',
  SPELL_PERIODIC_DAMAGE: 'tick',
  SPELL_PERIODIC_MISSED: 'tick',
  DAMAGE_SHIELD: 'reflected',
  DAMAGE_SHIELD_MISSED: 'reflected',
  DAMAGE_SPLIT: 'shared',
  ENVIRONMENTAL_DAMAGE: 'environment',
};

/** In milliseconds. The log has what shields absorbed right before the attack itself. */
const MAX_ABSORB_GAP = 100;

/**
 * Finds all the attacks on a player, in the order of the log. What hit has the same damage as in `findDamageTaken`. Each
 * attack is there once, although the log has a blow twice. The deaths are those of this player.
 */
export function findImpacts(
  fight: Fight,
  guid: string,
  events: readonly PlayerEvent[],
  deaths: readonly Death[],
): Impact[] {
  const deadly = new Set(deaths.map(({ killingBlow }) => killingBlow.index));
  let absorbs: AbsorbEvent[] = [];
  return events.flatMap(({ event, time, index }) => {
    if (!('target' in event) || event.target?.guid !== guid) {
      return [];
    }
    if (event.kind === 'absorb') {
      absorbs.push(event);
      return [];
    }
    if (!isAttack(event)) {
      return [];
    }
    const own = absorbs.filter((absorb) => isAbout(absorb, event));
    absorbs = absorbs.filter((absorb) => !own.includes(absorb));
    const shields = own.map(({ shield, shieldSource, amount }) => ({
      shield,
      source: shieldSource,
      amount,
    }));
    const isAfterEnd = event.time > fight.endTime;
    return { ...readAttack(event), time, index, shields, isDeadly: deadly.has(index), isAfterEnd };
  });
}

/**
 * Leaves out the event about the enemy that the log has for each blow, next to the one about the player. What a friend
 * does without an effect is no attack either, such as a buff that an immune player does not get.
 */
function isAttack(event: LogEvent): event is Attack {
  if (event.kind === 'miss' && event.missType !== 'ABSORB') {
    const { source, target } = event;
    return !(source && isFriendly(source) && isFriendly(target));
  }
  return isDamageTaken(event);
}

/** The log does not always tell who attacked when a shield absorbs something. */
function isAbout({ spell, source, time }: AbsorbEvent, attack: Attack): boolean {
  const isBySame = !source || source.guid === attack.source?.guid;
  return isBySame && spell?.id === attack.spell?.id && attack.time - time <= MAX_ABSORB_GAP;
}

type Reading = Omit<Impact, keyof Instant | 'shields' | 'isDeadly' | 'isAfterEnd'>;

function readAttack(event: Attack): Reading {
  const { source } = event;
  const kind = KINDS[event.type];
  const { blocked = 0, resisted = 0, ...damage } = readDamage(event);
  const attack = { source, kind, ...damage, blocked, resisted };
  if (event.kind === 'miss') {
    return { ...attack, ...readMiss(event), crushing: false };
  }
  const { school, crushing, state } = event;
  const { health: after, maxHealth } = state;
  const max = maxHealth >= Math.max(1, after) ? maxHealth : undefined;
  return {
    ...attack,
    school,
    crushing,
    health: { before: findHealthBefore(event, state), after, max },
  };
}

/** Reads what is different if an attack did not hit, or only hit shields. */
function readMiss({ missType, spell, amount }: MissEvent): Partial<Reading> & { school: number } {
  const school = spell?.school ?? PHYSICAL;
  if (missType === 'ABSORB') {
    return { school };
  }
  const blocked = missType === 'BLOCK' ? amount : 0;
  const resisted = missType === 'RESIST' ? amount : 0;
  return { school, avoidedBy: missType, amount: 0, absorbed: 0, blocked, resisted };
}
