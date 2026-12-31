import { assertNever } from '../../shared/assert-never';
import type {
  CastSignal,
  Circle,
  KnownBoss,
  Mechanic,
  MechanicArea,
  PhaseStart,
  PoolSignal,
  Signal,
} from '../mechanic';

/** Where Wowhead has the page of a spell of World of Warcraft Forever, before its ID. */
const SPELL_PAGES = 'https://www.wowhead.com/forever/spell=';

/** If at least so many IDs follow each other, the list only has the first and the last one. */
const MIN_RANGE = 3;

const OR_LIST = new Intl.ListFormat('en-GB', { type: 'disjunction' });

const INTRODUCTION = `# What ForeverLogs knows about each boss

\`make boss-list\` writes this list from the files in [src/app/mechanics](../src/app/mechanics). Do not edit it by hand: change the file of the boss, and run the command again. The comments in these files tell more about each mechanic.`;

const EXPLANATION = `A boss counts as confirmed once logs have most of its mechanics. What they do not have yet comes from guides, whose IDs can be wrong. A boss that is not confirmed has neither areas nor phases, because only logs can confirm those.

## How to read the tables

- **Mechanic:** its name leads to the spell on Wowhead.
- **In the log:** what tells that it happens, with the IDs of the spells. A debuff is always on a player.
- **Hits:** the IDs of its damage. They often differ from the ID of the cast.
- **Who can avoid it:** who takes none of these hits by standing and moving well. The site counts them as avoidable damage. This is empty if nobody can avoid them, or if that also depends on others, such as somebody who has to dispel or interrupt.
- **In the replay:** what the drawing of the room shows. The journal tells about every mechanic.`;

/** A boss of the list. */
export interface ListedBoss {
  encounterId: number;
  boss: KnownBoss;
  /** The path to its file, from the folder of the list. */
  file: string;
}

/** A raid of the list, with the name that the game has for it. */
export interface ListedRaid {
  name: string;
  bosses: readonly ListedBoss[];
}

/** Tells what the site knows about each boss, in Markdown. */
export function describeBosses(raids: readonly ListedRaid[]): string {
  const chapters = raids.flatMap(({ name, bosses }) => [`## ${name}`, ...bosses.map(describeBoss)]);
  return joinParts([INTRODUCTION, describeAll(raids), EXPLANATION, ...chapters]);
}

function describeAll(raids: readonly ListedRaid[]): string {
  const counted = ['Encounter', 'Mechanics', 'Areas', 'Phases'];
  const rows = raids.flatMap(({ name: raid, bosses }) =>
    bosses.map(({ encounterId, boss: { name, mechanics, phases = [], isFromGuides } }) => {
      const areas = mechanics.flatMap((mechanic) => mechanic.areas ?? []);
      const phaseNames = new Set(phases.map((phase) => phase.name));
      const counts = [encounterId, mechanics.length, areas.length, phaseNames.size].map(String);
      const link = `[${name}](#${toAnchor(name)})`;
      return [raid, link, ...counts, isFromGuides ? '**Not yet**' : 'Yes'];
    }),
  );
  return drawTable(['Raid', 'Boss', ...counted, 'Confirmed by a log'], rows);
}

function describeBoss({ encounterId, boss, file }: ListedBoss): string {
  const { name, mechanics, phases = [], avoidableCreatures = [], isFromGuides } = boss;
  const source = `Encounter ${encounterId.toString()}, from [${file.replace(/^.*\//, '')}](${file}).`;
  return joinParts([
    `### ${name}`,
    isFromGuides ? `${source} No log has confirmed it yet.` : source,
    drawTable(
      ['Mechanic', 'In the log', 'Hits', 'Who can avoid it', 'In the replay'],
      mechanics.map(describeMechanic),
    ),
    avoidableCreatures.length > 0
      ? `Everybody can also avoid the melee attacks of any creature ${anyOf(avoidableCreatures)}. The replay shows who gets hit.`
      : '',
    phases.length > 0
      ? drawTable(
          ['Phase', 'Starts when'],
          phases.map((phase) => [phase.name, describeStart(phase.start)]),
        )
      : '',
  ]);
}

function describeMechanic(mechanic: Mechanic): string[] {
  const { name, signal, hits = [], avoidableBy } = mechanic;
  const spell = findNamesake(mechanic);
  const avoidable = { all: 'Everybody', others: "Everybody but the enemy's target" };
  return [
    spell === undefined ? name : `[${name}](${SPELL_PAGES}${spell.toString()})`,
    describeSignal(signal),
    describeIds(hits),
    avoidableBy ? avoidable[avoidableBy] : '',
    describeDrawing(mechanic),
  ];
}

/** Finds the spell that has the name of the mechanic: see `Mechanic.name`. */
function findNamesake({ signal, hits = [] }: Mechanic): number | undefined {
  const spells = signal?.spells ?? [];
  const [spell] = signal?.kind === 'pool' ? [...hits, ...spells] : [...spells, ...hits];
  return spell;
}

function describeSignal(signal: Signal | undefined): string {
  switch (signal?.kind) {
    case 'aura':
      return signal.on === 'player'
        ? `Debuff ${anyOf(signal.spells)}`
        : `Aura ${anyOf(signal.spells)} of an enemy`;
    case 'ground':
      return `Aura ${anyOf(signal.spells)} on the ground`;
    case 'pool':
      return describePool(signal);
    case 'cast':
      return describeCast(signal);
    case undefined:
      return 'Only its hits';
    default:
      return assertNever(signal);
  }
}

function describePool({ leftBy, spells, delay, clears }: PoolSignal): string {
  const places = {
    aura: `Where debuff ${anyOf(spells)} ends`,
    cast: `Where an enemy casts ${anyOf(spells)}`,
  };
  const parts = [
    places[leftBy],
    ...(delay === undefined ? [] : [`active after ${describeTime(delay)}`]),
    ...(clears === undefined ? [] : [`gone when it takes debuff ${clears.toString()} away`]),
  ];
  return parts.join(', ');
}

function describeCast({ on, spells, castTime, lasts }: CastSignal): string {
  const parts = [
    `Cast ${anyOf(spells)}${on ? ' at a player' : ''}`,
    ...(castTime === undefined ? [] : [`takes ${describeTime(castTime)}`]),
    ...(lasts === undefined ? [] : [`goes on for ${describeTime(lasts)}`]),
  ];
  return parts.join(', ');
}

/** Tells what `MechanicReplay` shows. */
function describeDrawing({ signal, hits, avoidableBy, areas = [], hasLink }: Mechanic): string {
  const parts = [
    ...(isCarried(signal) ? ['Who carries it'] : []),
    ...(hasLink ? ['Line to the enemy'] : []),
    ...areas.map((area) => describeArea(area, signal)),
    ...(avoidableBy || (hits && areas.length > 0) ? ['Who gets hit'] : []),
  ];
  return parts.length > 0 ? parts.join('<br>') : 'Only in the journal';
}

function describeArea(area: MechanicArea, signal: Signal | undefined): string {
  switch (area.kind) {
    case 'circle': {
      const kind = area.isHelpful ? 'Helpful circle' : 'Circle';
      const time = area.isOnlyAtEnd ? ' when it ends' : '';
      return `${kind} with a radius of ${area.radius.toString()} yards ${describeMiddle(area, signal)}${time}`;
    }
    case 'cone': {
      const side = area.isBehind ? 'behind' : 'in front of';
      return `Cone of ${area.reach.toString()} yards ${side} the enemy, ${area.angle.toString()}° to each side`;
    }
    default:
      return assertNever(area);
  }
}

function describeMiddle({ around }: Circle, signal: Signal | undefined): string {
  if (signal?.kind === 'ground' || signal?.kind === 'pool') {
    return 'on the ground';
  }
  if (around === 'target') {
    return 'around where its target is when the cast ends';
  }
  return isCarried(signal) && !around ? 'around the player' : 'around the enemy';
}

/** Whether a player carries the mechanic. */
function isCarried(signal: Signal | undefined): boolean {
  return (signal?.kind === 'aura' || signal?.kind === 'cast') && signal.on === 'player';
}

function describeStart(start: PhaseStart | undefined): string {
  switch (start?.kind) {
    case 'auraStart':
      return `An enemy gets aura ${start.spell.toString()}`;
    case 'auraEnd':
      return start.on
        ? `No player has debuff ${start.spell.toString()} any longer`
        : `No enemy has aura ${start.spell.toString()} any longer`;
    case 'cast':
      return `An enemy casts ${start.spell.toString()}`;
    case 'joins':
      return `Creature ${start.creature} joins the fight`;
    case 'dead':
      return `No creature ${anyOf(start.creatures)} is alive any longer`;
    case 'health':
      return `Creature ${start.creature} has less than ${(100 * start.below).toString()}% of its health`;
    case undefined:
      return 'The fight starts';
    default:
      return assertNever(start);
  }
}

function anyOf(ids: readonly (number | string)[]): string {
  return OR_LIST.format(ids.map(String));
}

/** In the order of the numbers. */
function describeIds(ids: readonly number[]): string {
  const ranges: { first: number; last: number }[] = [];
  for (const id of [...ids].sort((one, other) => one - other)) {
    const range = ranges.at(-1);
    if (range?.last === id - 1) {
      range.last = id;
    } else {
      ranges.push({ first: id, last: id });
    }
  }
  const parts = ranges.flatMap(({ first, last }) => {
    const count = last - first + 1;
    return count < MIN_RANGE
      ? Array.from({ length: count }, (_, index) => (first + index).toString())
      : `${first.toString()} to ${last.toString()}`;
  });
  return parts.join(', ');
}

function describeTime(milliseconds: number): string {
  return `${(milliseconds / 1000).toString()} s`;
}

function drawTable(titles: readonly string[], rows: readonly (readonly string[])[]): string {
  return [titles, titles.map(() => '---'), ...rows]
    .map((cells) => `| ${cells.join(' | ')} |`)
    .join('\n');
}

/** Leaves out the empty ones. */
function joinParts(parts: readonly string[]): string {
  return parts.filter((part) => part !== '').join('\n\n');
}

/** The end of the address with which GitHub jumps to a heading. */
function toAnchor(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, '')
    .replaceAll(' ', '-');
}
