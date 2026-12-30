import type { Fight } from '../combat-log/fight';
import { type Death, findDeaths, type HealthChange } from '../combat-log/find-deaths';
import type { Spell } from '../combat-log/log-event';
import { creatureId, isPlayer } from '../combat-log/unit';
import { assertNever } from '../shared/assert-never';
import type { MechanicHit, Occurrence } from './find-occurrences';
import type { PhaseSpan } from './find-phases';
import { isTold } from './find-player-hits';
import type { Mechanic } from './mechanic';

/**
 * In milliseconds. After a longer pause, what a mechanic starts has another line. So a mark on three players has only
 * one, and so do many mushrooms that appear one after the other.
 */
const MAX_WAVE = 2000;

/** In milliseconds. After a longer pause, the hits of something on the ground have another line. */
const MAX_PAUSE = 5000;

/**
 * In milliseconds. A line tells about this much of the fight at most, so that a visitor who goes to its time soon
 * sees what it is about. The slowest mechanic in the logs, Lunar Cascade, kills players 11 seconds after its start.
 */
const MAX_LENGTH = 12_000;

/** A part of the journal. */
export interface Chapter {
  /** Missing for what happened before the first phase, and if the site does not know the phases. */
  phase?: PhaseSpan;
  /** In the order of time. */
  lines: readonly JournalLine[];
}

/** Something that the journal tells. All players are GUIDs, except those who died. */
export type JournalLine = MechanicLine | DeathLine;

/** A mechanic happened. */
export interface MechanicLine {
  kind: 'mechanic';
  /** When it started, in milliseconds after the pull. Without a mark or a cast, this is the first hit. */
  time: number;
  mechanic: Mechanic;
  /** As in `Occurrence`. */
  spell: Spell;
  /** The players who got it, such as a mark. */
  carriers: readonly string[];
  /** The other players whom it hit. */
  hit: readonly string[];
  /** Who stopped the cast or the channel. */
  interruptedBy: readonly string[];
  /** Those whom it killed. Has a player twice who came back and died again. */
  killed: readonly Death[];
  /** Those who still carried it when something else killed them. */
  diedWithIt: readonly Death[];
}

/** Players died, but of no mechanic, or so long after its start that it had to be another line. */
export interface DeathLine {
  kind: 'death';
  /** When the first of them died, in milliseconds after the pull. */
  time: number;
  /** What killed the first of them. The others died of the same. */
  killingBlow: HealthChange;
  /** The mechanic that killed them so long after its start. Missing if they died of no mechanic. */
  killer?: Pick<MechanicLine, 'mechanic' | 'spell'>;
  /** As in `MechanicLine`. */
  killed: readonly Death[];
}

/** A line about a mechanic that still gets the deaths. */
interface Draft {
  time: number;
  mechanic: Mechanic;
  spell: Spell;
  /** The marks or the casts. There are none if this is only about hits. */
  starts: readonly Occurrence[];
  hits: readonly MechanicHit[];
  killed: Death[];
  diedWithIt: Death[];
}

/**
 * Tells what happened in a fight: each time that a mechanic did something, and how each player died. Every death is
 * in one line only. These are the only lines if the site does not know the boss.
 */
export function findJournal(
  fight: Fight,
  occurrences: readonly Occurrence[],
  phases: readonly PhaseSpan[],
): Chapter[] {
  const deaths = findDeaths(fight);
  const drafts = draftLines(occurrences, deaths);
  /** No mechanic has to do with these. */
  const rest: Death[] = [];
  for (const death of deaths) {
    (findPlace(death, drafts) ?? rest).push(death);
  }
  const lines = [...drafts.map(describeMechanic), ...describeDeaths(rest, drafts)].sort(
    (line, other) => line.time - other.time,
  );
  const parts = phases[0]?.from === 0 ? phases : [undefined, ...phases];
  return parts.map((phase) => ({
    phase,
    lines: lines
      .filter(({ time }) => phases.filter(({ from }) => from <= time).at(-1) === phase)
      .filter((line) => !isInHeading(line, phase)),
  }));
}

/** Whether the heading of a phase already tells all of a line, because the phase has the name of what starts it. */
function isInHeading(line: JournalLine, phase?: PhaseSpan): boolean {
  if (line.kind !== 'mechanic' || line.time !== phase?.from) {
    return false;
  }
  const { mechanic, carriers, hit, interruptedBy, killed } = line;
  return (
    mechanic.name.includes(phase.name) &&
    [carriers, hit, interruptedBy, killed].every((players) => players.length === 0)
  );
}

/** Drafts the lines of all mechanics, in the order of time. There is none for a cast that ended by itself. */
function draftLines(occurrences: readonly Occurrence[], deaths: readonly Death[]): Draft[] {
  const told = occurrences.filter(({ isStopped, interrupt }) => !isStopped || interrupt);
  const mechanics = new Set(told.map(({ mechanic }) => mechanic));
  return [...mechanics]
    .flatMap((mechanic) =>
      draftMechanic(
        mechanic,
        told.filter((occurrence) => occurrence.mechanic === mechanic),
        deaths,
      ),
    )
    .sort((draft, other) => draft.time - other.time);
}

function draftMechanic(
  { signal, hits }: Mechanic,
  occurrences: readonly Occurrence[],
  deaths: readonly Death[],
): Draft[] {
  switch (signal?.kind) {
    case 'aura':
    case 'cast':
      return [false, true].flatMap((isStopped) =>
        draftWaves(
          occurrences.filter((occurrence) => occurrence.isStopped === isStopped),
          deaths,
        ),
      );
    case 'pool':
      // One that hurts nobody has a line when it appears.
      return hits ? draftHits(occurrences) : draftWaves(occurrences, deaths);
    case 'ground':
    case undefined:
      return draftHits(occurrences);
    default:
      return assertNever(signal);
  }
}

/**
 * Each line has what starts at about the same time, with all the hits of that. What kills a player too late for this
 * line starts another one, which then has the death.
 */
function draftWaves(occurrences: readonly Occurrence[], deaths: readonly Death[]): Draft[] {
  const starts = occurrences.map((occurrence) => {
    return { time: occurrence.from, end: findLastKill(occurrence, deaths), occurrence };
  });
  return splitByTime(starts, MAX_LENGTH, MAX_WAVE).map((wave) => {
    const { mechanic, spell } = wave[0].occurrence;
    return {
      time: wave[0].time,
      mechanic,
      spell,
      starts: wave.map(({ occurrence }) => occurrence),
      hits: wave.flatMap(({ occurrence }) => occurrence.hits),
      killed: [],
      diedWithIt: [],
    };
  });
}

/** Finds when it last killed a player. This leaves out who died so late that no line about it can have the death. */
function findLastKill({ from, hits }: Occurrence, deaths: readonly Death[]): number | undefined {
  return hits
    .filter(({ time }) => time - from <= MAX_LENGTH)
    .filter((hit) => deaths.some((death) => isKilledBy(death, hit)))
    .at(-1)?.time;
}

/** Each line has hits, because something on the ground can hit nobody for a long time, or never. */
function draftHits(occurrences: readonly Occurrence[]): Draft[] {
  const all = occurrences
    .flatMap((occurrence) => occurrence.hits.map((hit) => ({ time: hit.time, hit, occurrence })))
    .sort((one, other) => one.time - other.time);
  return splitByTime(all, MAX_LENGTH, MAX_PAUSE).map((group) => {
    const { mechanic, spell } = group[0].occurrence;
    return {
      time: group[0].time,
      mechanic,
      spell,
      starts: [],
      hits: group.map(({ hit }) => hit),
      killed: [],
      diedWithIt: [],
    };
  });
}

/**
 * Splits what is in the order of time into groups that take no longer than this, and that have no longer pause. Only
 * what takes a while has an end.
 */
function splitByTime<Item extends { time: number; end?: number }>(
  items: readonly Item[],
  maxLength: number,
  maxPause = maxLength,
): [Item, ...Item[]][] {
  const groups: [Item, ...Item[]][] = [];
  for (const item of items) {
    const { time, end = time } = item;
    const group = groups.at(-1);
    const last = group?.at(-1) ?? item;
    if (group && end - group[0].time <= maxLength && time - last.time <= maxPause) {
      group.push(item);
    } else {
      groups.push([item]);
    }
  }
  return groups;
}

/** Finds where a death belongs: to the mechanic that killed the player, or else to the last one that they got. */
function findPlace(death: Death, drafts: readonly Draft[]): Death[] | undefined {
  const { time } = death.killingBlow;
  const killer = findKiller(death, drafts);
  const draft = killer ?? findCarried(death.player, time, drafts);
  if (!draft || time - draft.time > MAX_LENGTH) {
    return undefined;
  }
  return killer ? draft.killed : draft.diedWithIt;
}

/** Finds the mechanic that killed a player, however long after its start. */
function findKiller(death: Death, drafts: readonly Draft[]): Draft | undefined {
  return drafts.find(({ hits }) => hits.some((hit) => isKilledBy(death, hit)));
}

/** Whether a hit was the killing blow. */
function isKilledBy({ player, killingBlow }: Death, hit: MechanicHit): boolean {
  const { time, spell, source } = killingBlow;
  return (
    hit.player === player &&
    hit.time === time &&
    hit.spell.id === spell?.id &&
    hit.source?.guid === source?.guid
  );
}

/**
 * Finds the last mechanic that a player got and still carries. This is not always the last draft, because the time of
 * a draft is when the first of its players got it.
 */
function findCarried(player: string, time: number, drafts: readonly Draft[]): Draft | undefined {
  return drafts
    .flatMap((draft) => draft.starts.map((start) => ({ draft, start })))
    .filter(({ start: { unit, from, to } }) => unit?.guid === player && from <= time && time <= to)
    .sort((one, other) => one.start.from - other.start.from)
    .at(-1)?.draft;
}

function describeMechanic(draft: Draft): MechanicLine {
  const { time, mechanic, spell, starts, hits, killed, diedWithIt } = draft;
  const carriers = listOnce(starts.flatMap(({ unit }) => unit?.guid ?? []).filter(isPlayer));
  const hit = listOnce(hits.filter(isTold).map(({ player }) => player));
  return {
    kind: 'mechanic',
    time,
    mechanic,
    spell,
    carriers,
    hit: hit.filter((player) => !carriers.includes(player)),
    interruptedBy: listOnce(starts.flatMap(({ interrupt }) => interrupt?.player ?? [])),
    killed,
    diedWithIt,
  };
}

/** Those who die of the same at about the same time share a line. */
function describeDeaths(deaths: readonly Death[], drafts: readonly Draft[]): DeathLine[] {
  const blows = listOnce(deaths.map(identifyBlow));
  return blows
    .map((blow) => deaths.filter((death) => identifyBlow(death) === blow))
    .flatMap((others) => splitByTime(others, MAX_LENGTH))
    .map((group) => {
      const [first] = group;
      const killer = findKiller(first, drafts);
      return {
        kind: 'death',
        time: first.time,
        killingBlow: first.killingBlow,
        killer: killer && { mechanic: killer.mechanic, spell: killer.spell },
        killed: group,
      };
    });
}

/** This is the same for two deaths by the same spell of the same player, or of creatures with the same name. */
export function identifyBlow({
  killingBlow: { kind, spell, environment, source },
}: Pick<Death, 'killingBlow'>): string {
  const guid = source?.guid ?? '';
  const author = isPlayer(guid) ? guid : creatureId(guid);
  return [kind === 'unknown', spell?.id, environment, author].join(' ');
}

function listOnce(texts: readonly string[]): string[] {
  return [...new Set(texts)];
}
