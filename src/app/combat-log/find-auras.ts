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
  count: number;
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
  /** When it was cast again before it ended. */
  renewals: number[];
  /** Its number of stacks, first at its start and then at each change. */
  stacks: Step[];
}

type Aura = Pick<AuraEvent, 'auraType' | 'spell' | 'source' | 'target'>;

/** The game gives this one with every food, and only lists its ID at the pull. The log never names it. */
const WELL_FED: Pick<Aura, 'auraType' | 'spell'> = {
  auraType: 'BUFF',
  spell: { id: 1243969, name: 'Well Fed', school: 1 },
};

/** In milliseconds. The game may no longer see a creature whose auras have no event for this long. */
const MIN_SILENCE = 3000;
/** In milliseconds. The log takes no longer to list all the auras of a creature. */
const MAX_LISTING = 10;
/** See `endLostAuras`. */
const MIN_LOST_AURAS = 5;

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
  private readonly ended = new Set<AuraSpan>();
  /** When each creature last came back into sight, by GUID. As `from` of a span. */
  private readonly returns = new Map<string, number>();
  /** The last event that renewed each span. */
  private readonly renewed = new Map<AuraSpan, AuraEvent>();
  /** The auras that the events name, by the ID of the spell. */
  private readonly named = new Map<number, Pick<Aura, 'auraType' | 'spell'>>();
  /** With how many stacks a spell starts, by the keys of `stackKeys`. */
  private readonly firstStacks = new Map<string, number>();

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
      this.start(aura, 0, auraKey(aura), aura.stacks);
    });
  }

  add(event: LogEvent): void {
    this.history.add(event);
    if (event.kind === 'combatantInfo') {
      this.addListed(event);
    }
    if (event.kind === 'aura' && event.time <= this.fight.endTime) {
      this.addAura(event);
    }
  }

  finish(): AuraSpan[] {
    const units = new Map<string, AuraSpan[]>();
    for (const span of this.spans) {
      if (span.stacks.length === 0) {
        span.stacks.push({ time: span.from, count: this.guessFirstStacks(span) });
      }
      const { guid } = span.target;
      units.set(guid, [...(units.get(guid) ?? []), span]);
    }
    for (const [guid, spans] of units) {
      if (!isPlayer(guid)) {
        this.endLostAuras(spans);
      }
    }
    return this.spans;
  }

  private addAura(event: AuraEvent): void {
    // The log can have an event from just before the pull after it.
    const time = Math.max(0, timeInFight(event, this.fight));
    switch (event.type) {
      case 'SPELL_AURA_APPLIED':
        this.apply(event, time);
        break;
      case 'SPELL_AURA_REFRESH':
        this.renew(event, time);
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
   * A player can have the same aura twice. But a creature that seems to get it twice has just come into
   * sight: then the log starts all the auras that it has, also those that it already had.
   */
  private apply(event: AuraEvent, time: number): void {
    const { source, target } = event;
    const known = isPlayer(target.guid)
      ? undefined
      : this.findActive(event)?.find((span) => span.source?.guid === source?.guid);
    if (!known) {
      this.start(event, time);
      return;
    }
    if (known.from < time - MAX_LISTING) {
      this.endUnlisted(event, time);
    }
    this.renew(event, time);
  }

  /**
   * Ends what a creature no longer has when it comes back into sight, which is what the log does not start
   * again at that moment. It ended after the last event about the creature, and nothing tells when.
   */
  private endUnlisted(event: AuraEvent, time: number): void {
    const { guid } = event.target;
    // The other auras of the same list come here too.
    if ((this.returns.get(guid) ?? -Infinity) >= time - MAX_LISTING) {
      return;
    }
    const times = this.spans
      .filter(({ target }) => target.guid === guid)
      .flatMap((span) => this.listTimes(span))
      .filter((other) => other < time - MAX_LISTING);
    const lastSeen = Math.max(...times);
    if (time - lastSeen < MIN_SILENCE) {
      return;
    }
    this.returns.set(guid, time);
    const listed = new Set(this.findListed(event));
    for (const [key, spans] of this.active) {
      const gone = spans.filter((span) => span.target.guid === guid && !listed.has(span));
      gone.forEach((span) => {
        this.close(span, lastSeen);
      });
      this.active.set(
        key,
        spans.filter((span) => !gone.includes(span)),
      );
    }
  }

  /** Finds the auras of a creature that the log starts together with this one. */
  private findListed({ target, time }: AuraEvent): AuraSpan[] {
    return this.fight.events.flatMap((event) =>
      event.type === 'SPELL_AURA_APPLIED' &&
      event.target.guid === target.guid &&
      Math.abs(event.time - time) <= MAX_LISTING
        ? (this.findActive(event) ?? [])
        : [],
    );
  }

  /** Adds what the player had from before the recording, if another event tells what the spell is. */
  private addListed({ playerGuid, auras }: CombatantInfoEvent): void {
    for (const { casterGuid, spellId } of auras) {
      const aura = this.named.get(spellId);
      const isKnown = this.spans.some(
        ({ spell, target }) => spell.id === spellId && target.guid === playerGuid,
      );
      if (aura && !isKnown) {
        const source = isPlayer(casterGuid) ? this.describePlayer(casterGuid) : undefined;
        this.start({ ...aura, source, target: this.describePlayer(playerGuid) }, 0);
      }
    }
  }

  private describePlayer(guid: string): Unit {
    return { guid, name: this.history.playerName(guid) ?? '', flags: 0, raidFlags: 0 };
  }

  /** Gives the spans of the aura that go on, or nothing if the site leaves the aura out. */
  private start(
    aura: Aura,
    time: number,
    key = casterKey(aura),
    stacks?: number,
  ): AuraSpan[] | undefined {
    const owner = this.findOwner(aura);
    if (!owner) {
      return undefined;
    }
    const { auraType: type, spell, source, target } = aura;
    const steps = stacks === undefined ? [] : [{ time, count: stacks }];
    const times = { from: time, to: this.duration, renewals: [], stacks: steps };
    const span: AuraSpan = { type, spell, source, target, ...owner, ...times };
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
    return !spans && isPlayer(event.target.guid) ? this.start(event, 0) : spans;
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

  /** The first change also tells how many stacks there were before. The log does not have that. */
  private changeStacks({ stacks: count = 1, ...event }: AuraEvent, time: number): void {
    const span = this.findActive(event)?.at(-1);
    if (!span) {
      return;
    }
    if (span.stacks.length === 0) {
      const first = event.type === 'SPELL_AURA_REMOVED_DOSE' ? count + 1 : count - 1;
      span.stacks.push({ time: span.from, count: first });
      this.learnFirstStacks(span, first);
    }
    span.stacks.push({ time, count });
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
      this.close(span, time);
    }
  }

  private close(span: AuraSpan, time: number): void {
    span.to = time;
    this.ended.add(span);
  }

  /**
   * Ends the auras of a creature that the game no longer sees, such as one that fog hides, and that does
   * not come back with any of them. The log has nothing about it then, not even the end of its auras. So if
   * several auras have no event for a while and none of them ever has one again, they are gone since the
   * last event about the creature.
   */
  private endLostAuras(spans: AuraSpan[]): void {
    const times = spans.flatMap((span) => this.listTimes(span)).sort((a, b) => a - b);
    times.forEach((time, index) => {
      if ((times[index + 1] ?? this.duration) - time < MIN_SILENCE) {
        return;
      }
      const active = spans.filter(({ from, to }) => from <= time && time < to);
      const areLost = active.every((span) => Math.max(...this.listTimes(span)) <= time);
      if (areLost && active.length >= MIN_LOST_AURAS) {
        active.forEach((span) => {
          span.to = time;
        });
      }
    });
  }

  /** When the log had an event about the aura. */
  private listTimes(span: AuraSpan): number[] {
    const { from, to, renewals, stacks } = span;
    const changes = stacks.map(({ time }) => time);
    return [from, ...renewals, ...changes, ...(this.ended.has(span) ? [to] : [])];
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
