import { assertNever } from '../shared/assert-never';
import type { Fight } from './fight';
import { isDamageTaken, readDamage } from './find-damage';
import { readHeal } from './find-healing';
import { type Hit, type Instant, timeInFight } from './hit';
import type { DeathEvent, LogEvent, UnitState } from './log-event';
import { isPlayer } from './unit';

/** In milliseconds. How long before the killing blow the recap of a death starts. */
export const RECAP_LENGTH = 10_000;

/** In milliseconds. The spirit of a priest lasts for 15 seconds, but the log can have its end a bit later. */
const MAX_SPIRIT_TIME = 16_000;

const NO_AMOUNT = { amount: 0, absorbed: 0, critical: false };

type KnownHealth = Pick<UnitState, 'health' | 'maxHealth'>;

/** The health of a player when something changed it. */
export interface Health {
  before: number;
  after: number;
  max: number;
}

/**
 * Something that changed the health of a player, or that shields absorbed. An `unknown` change has the place of the
 * event that showed it.
 */
export interface HealthChange extends Hit, Instant {
  /**
   * An `instakill` takes all the health that is left, and has no amount. An `unknown` change is a loss
   * that the log does not explain: see `UnitState`.
   */
  kind: 'damage' | 'healing' | 'instakill' | 'unknown';
  /** Missing if the log did not tell the health of the player yet. */
  health?: Health;
}

export interface Death extends Instant {
  /** The GUID of the player. */
  player: string;
  /** What took the last health of the player. */
  killingBlow: HealthChange;
  /**
   * What changed the health of the player in the 10 seconds before the killing blow, which comes last.
   * It starts later if the player also died in that time.
   */
  recap: HealthChange[];
}

/** Finds the deaths of players, in the order of the fight. Neither Feign Death nor the end of a spirit counts. */
export function findDeaths(fight: Fight): Death[] {
  const lives = new Map<string, Life>();
  /** When each player died, until the log shows that they are back. */
  const dead = new Map<string, number>();
  return fight.events.flatMap((event, index) => {
    const time = timeInFight(event, fight);
    const change = readChange(event, { time, index });
    const player = findPlayer(event, change);
    const timeSinceDeath = time - (dead.get(player) ?? -Infinity);
    if (!isPlayer(player) || isAboutSpirit(event, timeSinceDeath, fight)) {
      return [];
    }
    if (hadHealth(event)) {
      dead.delete(player);
    }
    const life = lives.get(player) ?? new Life(player);
    lives.set(player, life);
    if (!isDeath(event)) {
      life.add({ time, index }, change, readState(event));
      return [];
    }
    lives.delete(player);
    dead.set(player, time);
    return life.end({ time, index });
  });
}

/** Follows the health of a player from the pull, or from an earlier death, until the next death. */
class Life {
  private readonly player: string;
  private readonly changes: HealthChange[] = [];
  /** The last health that the log told. */
  private known?: KnownHealth;
  /** A loss that the log does not explain, until it tells the health again. */
  private latestLoss?: HealthChange;

  constructor(player: string) {
    this.player = player;
  }

  /** Takes what changed the health, how much there is after it, or both. */
  add(instant: Instant, change?: HealthChange, state?: KnownHealth): void {
    const latest = state ?? this.known;
    if (this.isOver(latest)) {
      return;
    }
    if (state) {
      this.checkLatestLoss(state);
    }
    const health = latest && findHealth(latest, change);
    if (health) {
      this.follow(instant, health);
    }
    // The health can show that something else already killed the player.
    if (change && !this.isOver(latest)) {
      this.changes.push({ ...change, health });
    }
  }

  end({ time, index }: Instant): Death {
    const killingBlow = this.findKillingBlow() ?? this.addLoss({ time, index }, 0);
    const recap = this.changes.filter((change) => killingBlow.time - change.time <= RECAP_LENGTH);
    return { time, index, player: this.player, killingBlow, recap };
  }

  /** More hits can follow until the log has the death, but there is no health left to take. */
  private isOver(latest?: KnownHealth): boolean {
    return this.findKillingBlow() !== undefined && !latest?.health;
  }

  private findKillingBlow(): HealthChange | undefined {
    const last = this.changes.at(-1);
    return last?.kind === 'instakill' || last?.health?.after === 0 ? last : undefined;
  }

  /**
   * Takes back the latest loss if the log now has another maximum. A new maximum changes the health too,
   * and the log can have the new health first: see `UnitState`.
   */
  private checkLatestLoss({ maxHealth }: KnownHealth): void {
    const { changes, known, latestLoss } = this;
    if (latestLoss && known?.maxHealth !== maxHealth) {
      changes.splice(changes.indexOf(latestLoss), 1);
    }
    this.latestLoss = undefined;
  }

  /** Remembers the health, and adds a loss if there was more of it before. */
  private follow(instant: Instant, { before, after, max }: Health): void {
    const { known } = this;
    if (known?.maxHealth === max && before < known.health) {
      this.latestLoss = this.addLoss(instant, before);
    }
    this.known = { health: after, maxHealth: max };
  }

  /** Adds a loss that the log does not explain. */
  private addLoss({ time, index }: Instant, after: number): HealthChange {
    const { player, known } = this;
    const health = known && { before: known.health, after, max: known.maxHealth };
    const amount = health ? health.before - after : 0;
    const times = { time, index };
    const loss: HealthChange = { ...NO_AMOUNT, ...times, kind: 'unknown', player, amount, health };
    this.changes.push(loss);
    return loss;
  }
}

/** Tells how much health a unit had before an event that has its state. */
export function findHealthBefore(event: LogEvent, state: KnownHealth): number {
  return findHealth(state, readChange(event, { time: 0, index: 0 })).before;
}

/**
 * Tells whether a unit still has some health after an event, or had some until then. The first thing that the log
 * tells about a player who came back to life can be the hit that kills them again.
 */
export function hadHealth(event: LogEvent): boolean {
  const health = readState(event)?.health ?? 0;
  return health > 0 || (isDamageTaken(event) && readDamage(event).overkill > 0);
}

/**
 * Tells whether an event is about the spirit of a priest who died this many milliseconds before, and not about a player
 * who is alive: see `DeathEvent`.
 */
export function isAboutSpirit(event: LogEvent, timeSinceDeath: number, fight: Fight): boolean {
  if (timeSinceDeath > MAX_SPIRIT_TIME) {
    return false;
  }
  const state = readState(event);
  return state ? isSpirit(state, fight) : isDeath(event) && isPriest(event.target.guid, fight);
}

/** Tells it from the state of a dead player. A priest who just came back to life never has all the health and mana. */
export function isSpirit(state: UnitState, fight: Fight): boolean {
  const { guid, health, maxHealth, power, maxPower } = state;
  return health >= maxHealth && power >= maxPower && isPriest(guid, fight);
}

function isPriest(guid: string, { players }: Fight): boolean {
  return players.some((player) => player.guid === guid && player.playerClass === 'Priest');
}

function isDeath(event: LogEvent): event is DeathEvent {
  return event.kind === 'death' && !event.feigned;
}

/** Tells who died, or whose health the event has. Empty if it has neither. */
function findPlayer(event: LogEvent, change?: HealthChange): string {
  if (isDeath(event)) {
    return event.target.guid;
  }
  return change?.player ?? readState(event)?.guid ?? '';
}

function readState(event: LogEvent): UnitState | undefined {
  return 'state' in event ? event.state : undefined;
}

/** Reads what the event did to its target. Gives nothing if the target is as healthy as before. */
function readChange(event: LogEvent, { time, index }: Instant): HealthChange | undefined {
  if (event.kind === 'instakill') {
    const { source, target, spell } = event;
    return { ...NO_AMOUNT, kind: 'instakill', time, index, player: target.guid, source, spell };
  }
  const change = readDamageOrHeal(event);
  return change && change.amount > 0 ? { ...change, time, index } : undefined;
}

function readDamageOrHeal(event: LogEvent): Omit<HealthChange, keyof Instant> | undefined {
  if (event.kind === 'heal') {
    const { healer: source, target, ...heal } = readHeal(event);
    return { kind: 'healing', player: target.guid, source, ...heal };
  }
  if (isDamageTaken(event)) {
    const { source, target } = event;
    return { kind: 'damage', player: target.guid, source, ...readDamage(event) };
  }
  return undefined;
}

/**
 * The log has the health after damage and after a heal, but none for an `instakill`. That one gets the
 * last health before it.
 */
function findHealth({ health, maxHealth: max }: KnownHealth, change?: HealthChange): Health {
  if (!change) {
    return { before: health, after: health, max };
  }
  const { kind, amount, absorbed, overkill = 0 } = change;
  switch (kind) {
    case 'damage':
      return { before: health + amount - absorbed - overkill, after: health, max };
    case 'healing':
      return { before: health - amount, after: health, max };
    case 'unknown':
      return { before: health + amount, after: health, max };
    case 'instakill':
      return { before: health, after: 0, max };
    default:
      return assertNever(kind);
  }
}
