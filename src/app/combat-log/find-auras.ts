import { assertNever } from '../shared/assert-never';
import type { Fight } from './fight';
import { findAuthor, timeInFight } from './hit';
import type { AuraEvent, AuraType, CombatantInfoEvent, LogEvent, Spell, Unit } from './log-event';
import { auraKey, LogHistory } from './log-history';
import { isControlledByPlayer, isCreature, isFriendly, isPet, isPlayer } from './unit';

/** How many there are from a time on. */
export interface Step {
  /** In milliseconds after the pull. */
  time: number;
  /** As in `AuraEdge`. */
  index: number;
  count: number;
}

/**
 * How the site knows the start or the end of an aura: from its event, or because other events show it, such as when an
 * enemy was out of sight. It is `truncated` if the aura was already there at the pull, or still there at the end of the
 * fight.
 */
export type Evidence = 'observed' | 'inferred' | 'truncated';

/** Where an aura starts or ends in the log. */
export interface AuraEdge {
  /**
   * The place of the event in `Fight.events`. It tells what came first in the same millisecond. This is -1 at the pull,
   * and the number of events at the end of the fight.
   */
  index: number;
  evidence: Evidence;
}

/**
 * A time in which a unit had a buff or a debuff. A unit can have the same one twice at once, such as from
 * the enchantments of two weapons.
 */
export interface AuraSpan {
  type: AuraType;
  spell: Spell;
  /** Who had it. */
  target: Unit;
  /** Who cast it. Missing if the log does not tell. */
  source?: Unit;
  /** If not, a player of the raid had it, or a pet or a friend of the raid. */
  isOnEnemy: boolean;
  /**
   * The GUID of the player who had it, or who cast it on an enemy. Missing for a friend of the raid, and
   * for what the enemies cast on themselves.
   */
  player?: string;
  /** The unit that had it or that cast it for the player, such as a pet. Also a friend of the raid. */
  pet?: Unit;
  /** In milliseconds after the pull, which is also the start of what was there before. */
  from: number;
  /** As `from`. The end of the fight if the aura was still there. */
  to: number;
  start: AuraEdge;
  end: AuraEdge;
  /** When it was cast again before it ended. */
  renewals: number[];
  /** Its number of stacks, first at its start and then at each change. */
  stacks: Step[];
  /** How much a shield can absorb, first at its start and then each time when it was cast again. Missing if unknown. */
  sizes?: Step[];
}

type Aura = Pick<AuraEvent, 'auraType' | 'spell' | 'source' | 'target'>;

/** The game gives this one with nearly every food, and only lists its ID at the pull. The log never names it. */
const WELL_FED: Pick<Aura, 'auraType' | 'spell'> = {
  auraType: 'BUFF',
  spell: { id: 1243969, name: 'Well Fed', school: 1 },
};

/** When the log had something about a unit: an event about one of its auras, or its state. */
interface Sighting {
  /** The last one, in milliseconds after the pull. */
  time: number;
  /** As in `AuraEdge`. */
  index: number;
  /** The last long time without any, until the auras of the unit show what happened then. */
  absence?: { from: number; to: number; index: number };
}

/** What `AuraFinder.start` needs about the start of an aura. */
interface Start {
  /** In milliseconds after the pull. */
  time: number;
  edge: AuraEdge;
  /** The key under which the next events find the aura. Missing if it is the one of its caster. */
  key?: string;
  /** Missing if the log does not tell. */
  stacks?: number;
}

const NEVER: Sighting = { time: 0, index: -1 };
/** For what the log knows from before the pull. */
const AT_PULL: Start = { time: 0, edge: { index: -1, evidence: 'truncated' } };
/** For what only a later event shows. */
const BEFORE_EVENTS: Start = { time: 0, edge: { index: -1, evidence: 'inferred' } };

/** In milliseconds. For a shorter time, a creature is not out of sight. */
const MIN_ABSENCE = 3000;
/** In milliseconds. The log takes no longer to list all the auras of a creature that comes back. */
const MAX_LISTING = 10;
/** In milliseconds. The raid can ignore an enemy for a while, but it hardly does so until the end. */
const MIN_GONE = 20_000;

/**
 * Finds the buffs and the debuffs of the raid and of its enemies, with those from before the pull. It
 * leaves out those of totems and other guardians.
 */
export function findAuras(fight: Fight): AuraSpan[] {
  const finder = new AuraFinder(fight);
  fight.events.forEach((event) => {
    finder.add(event);
  });
  return finder.finish();
}

class AuraFinder {
  private readonly fight: Fight;
  private readonly duration: number;
  private readonly raid: ReadonlySet<string>;
  private readonly history: LogHistory;
  private readonly spans: AuraSpan[] = [];
  /** The spans that go on, by aura and caster. There is an empty list for an aura that ended. */
  private readonly active = new Map<string, AuraSpan[]>();
  /** By GUID. */
  private readonly sightings = new Map<string, Sighting>();
  /** The last event that renewed each span. */
  private readonly renewed = new Map<AuraSpan, AuraEvent>();
  /** The auras that the events name, by the ID of the spell. */
  private readonly named = new Map<number, Pick<Aura, 'auraType' | 'spell'>>();
  /** With how many stacks a spell starts, by the keys of `stackKeys`. */
  private readonly firstStacks = new Map<string, number>();
  /** The place of the current event, as in `AuraEdge`. */
  private index = -1;

  constructor(fight: Fight) {
    this.fight = fight;
    this.duration = fight.endTime - fight.startTime;
    this.raid = new Set(fight.players.map(({ guid }) => guid));
    this.history = new LogHistory(fight);
    this.named.set(WELL_FED.spell.id, WELL_FED);
    for (const event of [...fight.auras, ...fight.events]) {
      if (event.kind === 'aura') {
        this.named.set(event.spell.id, event);
      }
    }
    fight.auras.forEach((aura) => {
      this.history.add(aura);
    });
    fight.auras.forEach((aura) => {
      this.start(aura, { ...AT_PULL, key: auraKey(aura), stacks: aura.stacks });
    });
  }

  add(event: LogEvent): void {
    this.index++;
    this.history.add(event);
    if (event.kind === 'combatantInfo') {
      this.addListed(event);
    }
    if (event.time > this.fight.endTime) {
      return;
    }
    const time = timeInFight(event, this.fight);
    if (event.kind === 'aura') {
      this.see(event.target.guid, time);
      this.addAura(event, time);
    } else if (event.kind === 'death' && !isPlayer(event.target.guid)) {
      this.endLostAuras(event.target.guid, { time, index: this.index });
    } else if ('state' in event) {
      this.see(event.state.guid, time);
    }
  }

  finish(): AuraSpan[] {
    this.endGoneEnemies();
    for (const span of this.spans) {
      if (span.stacks.length === 0) {
        this.addFirstStacks(span, this.guessFirstStacks(span));
      }
    }
    return this.spans;
  }

  /**
   * The log can have nothing about an enemy that is gone, not even the end of its auras. If the raid had
   * cast some of them, it fought that enemy and would not have ignored it.
   */
  private endGoneEnemies(): void {
    const active = [...this.active.values()].flat();
    const fought = active.filter(({ isOnEnemy, player }) => isOnEnemy && player);
    for (const guid of new Set(fought.map(({ target }) => target.guid))) {
      const last = this.sightings.get(guid) ?? NEVER;
      if (this.duration - last.time >= MIN_GONE) {
        this.endLostAuras(guid, last);
      }
    }
  }

  private addAura(event: AuraEvent, time: number): void {
    switch (event.type) {
      case 'SPELL_AURA_APPLIED':
        this.apply(event, time);
        this.addSize(event, time);
        break;
      case 'SPELL_AURA_REFRESH':
        this.renew(event, time);
        this.addSize(event, time);
        break;
      case 'SPELL_AURA_APPLIED_DOSE':
        this.renew(event, time);
        this.changeStacks(event, time);
        break;
      case 'SPELL_AURA_REMOVED_DOSE':
        this.changeStacks(event, time);
        break;
      case 'SPELL_AURA_REMOVED':
        this.end(event, time);
        break;
      default:
        assertNever(event.type);
    }
  }

  /**
   * A player can have the same aura twice. If one starts on a creature that already has it, the log has the
   * start twice, or the creature was out of sight.
   */
  private apply(event: AuraEvent, time: number): void {
    const { guid } = event.target;
    const start = { time, edge: this.findEdge() };
    if (isPlayer(guid)) {
      this.start(event, start);
      return;
    }
    const known = this.findKnown(event);
    const absence = this.sightings.get(guid)?.absence;
    if (known && absence && this.lastTime(known) <= absence.from) {
      const { from, to, index } = absence;
      this.endLostAuras(guid, { time: from, index }, this.findListed(guid, to));
      this.sightings.set(guid, { time, index: this.index });
    }
    if (this.findKnown(event)) {
      this.renew(event, time);
    } else {
      this.start(event, start);
    }
  }

  private findKnown(event: AuraEvent): AuraSpan | undefined {
    return this.findActive(event)?.find((span) => span.source?.guid === event.source?.guid);
  }

  private see(guid: string, time: number): void {
    const { time: from, index, absence } = this.sightings.get(guid) ?? NEVER;
    const isBack = time - from >= MIN_ABSENCE;
    this.sightings.set(guid, {
      time,
      index: this.index,
      absence: isBack ? { from, to: time, index } : absence,
    });
  }

  /** Finds the auras that a creature still has when it comes back into sight. The log starts them again. */
  private findListed(guid: string, time: number): AuraSpan[] {
    return this.fight.events.flatMap((event) =>
      event.kind === 'aura' &&
      event.target.guid === guid &&
      Math.abs(timeInFight(event, this.fight) - time) <= MAX_LISTING
        ? (this.findKnown(event) ?? [])
        : [],
    );
  }

  /** Ends what a creature lost at that time: each of its auras without a later event, except for some. */
  private endLostAuras(
    guid: string,
    { time, index }: Pick<Sighting, 'time' | 'index'>,
    others: readonly AuraSpan[] = [],
  ): void {
    for (const spans of this.active.values()) {
      const span = spans.at(-1);
      if (span?.target.guid === guid && this.lastTime(span) <= time && !others.includes(span)) {
        span.to = time;
        span.end = { index, evidence: 'inferred' };
        spans.pop();
      }
    }
  }

  /** Adds what the player had from before the recording, if another event tells what the spell is. */
  private addListed({ playerGuid, auras }: CombatantInfoEvent): void {
    for (const { casterGuid, spellId } of auras) {
      const aura = this.named.get(spellId);
      const isKnown = this.spans.some(
        ({ spell, source, target }) =>
          spell.id === spellId && source?.guid === casterGuid && target.guid === playerGuid,
      );
      if (aura && !isKnown) {
        const source = isPlayer(casterGuid) ? this.describePlayer(casterGuid) : undefined;
        this.start({ ...aura, source, target: this.describePlayer(playerGuid) }, AT_PULL);
      }
    }
  }

  private describePlayer(guid: string): Unit {
    return { guid, name: this.history.playerName(guid) ?? '', flags: 0, raidFlags: 0 };
  }

  /** Gives the spans of the aura that go on, or nothing if the site leaves the aura out. */
  private start(
    aura: Aura,
    { time, edge, key = casterKey(aura), stacks }: Start,
  ): AuraSpan[] | undefined {
    const owner = this.findOwner(aura);
    if (!owner) {
      return undefined;
    }
    const { auraType: type, spell, source, target } = aura;
    const span: AuraSpan = {
      type,
      spell,
      source,
      target,
      ...owner,
      from: time,
      to: this.duration,
      start: edge,
      end: { index: this.fight.events.length, evidence: 'truncated' },
      renewals: [],
      stacks: stacks === undefined ? [] : [{ time, index: edge.index, count: stacks }],
    };
    this.spans.push(span);
    const active = [...(this.active.get(key) ?? []), span];
    this.active.set(key, active);
    return active;
  }

  /** Tells whose aura it is, or nothing for a totem and for an enemy that a player controls. */
  private findOwner({
    source,
    target,
  }: Aura): Pick<AuraSpan, 'isOnEnemy' | 'player' | 'pet'> | undefined {
    const { guid } = target;
    if (this.raid.has(guid)) {
      return { isOnEnemy: false, player: guid };
    }
    if (isPet(guid)) {
      return { isOnEnemy: false, player: this.history.owner(guid), pet: target };
    }
    if (!isCreature(guid) || isControlledByPlayer(target)) {
      return undefined;
    }
    return isFriendly(target)
      ? { isOnEnemy: false, pet: target }
      : { isOnEnemy: true, ...findAuthor(source, this.history) };
  }

  /**
   * The spans that an event can be about. It changes the last one if the unit has the aura twice. A player
   * already had the aura at the pull if the first event about it does not start it.
   */
  private findActive(event: AuraEvent): AuraSpan[] | undefined {
    const spans = this.active.get(casterKey(event)) ?? this.active.get(auraKey(event));
    return !spans && isPlayer(event.target.guid) ? this.start(event, BEFORE_EVENTS) : spans;
  }

  /** A cast that adds a stack can have two events, one for the stack and one for the refresh. */
  private renew(event: AuraEvent, time: number): void {
    const span = this.findActive(event)?.at(-1);
    if (!span) {
      return;
    }
    const last = this.renewed.get(span);
    if (last?.time !== event.time || last.type === event.type) {
      span.renewals.push(time);
    }
    this.renewed.set(span, event);
  }

  /** Only a shield has one. */
  private addSize(event: AuraEvent, time: number): void {
    if (event.absorb === undefined) {
      return;
    }
    const span = this.findActive(event)?.at(-1);
    if (span) {
      span.sizes ??= [];
      span.sizes.push({ time, index: this.index, count: event.absorb });
    }
  }

  /** The first change also tells how many stacks there were before. The log does not have that. */
  private changeStacks({ stacks: count = 1, ...event }: AuraEvent, time: number): void {
    const span = this.findActive(event)?.at(-1);
    if (!span) {
      return;
    }
    if (span.stacks.length === 0) {
      const first = event.type === 'SPELL_AURA_REMOVED_DOSE' ? count + 1 : count - 1;
      this.addFirstStacks(span, first);
      this.learnFirstStacks(span, first);
    }
    span.stacks.push({ time, index: this.index, count });
  }

  private addFirstStacks({ from, start, stacks }: AuraSpan, count: number): void {
    stacks.push({ time: from, index: start.index, count });
  }

  /**
   * An aura from before the pull can have lost some of its stacks. A creature that comes into sight can
   * have more than one cast gives, so the lowest number is the right one.
   */
  private learnFirstStacks(span: AuraSpan, count: number): void {
    if (span.from > 0) {
      stackKeys(span).forEach((key) => {
        this.firstStacks.set(key, Math.min(count, this.firstStacks.get(key) ?? count));
      });
    }
  }

  private guessFirstStacks(span: AuraSpan): number {
    const known = stackKeys(span).map((key) => this.firstStacks.get(key));
    return known.find((count) => count !== undefined) ?? 1;
  }

  private end(event: AuraEvent, time: number): void {
    const span = this.findActive(event)?.pop();
    if (span) {
      span.to = time;
      span.end = this.findEdge();
    }
  }

  /** The current event starts or ends an aura. */
  private findEdge(): AuraEdge {
    return { index: this.index, evidence: 'observed' };
  }

  /** When the log last had an event about the aura. */
  private lastTime({ from, renewals, stacks }: AuraSpan): number {
    return Math.max(from, renewals.at(-1) ?? 0, stacks.at(-1)?.time ?? 0);
  }
}

/**
 * As `auraKey`, but it also tells the creatures apart that cast the same spell. An aura from before the pull
 * has the other key, because its end can name another creature.
 */
function casterKey({ source, target, spell }: Aura): string {
  return [target.guid, spell.id, source?.guid].join(' ');
}

/** The number of stacks can depend on the talents of the caster. What others have is the next best guess. */
function stackKeys({ source, spell }: Aura | AuraSpan): string[] {
  return [[spell.id, source?.guid].join(' '), spell.id.toString()];
}
