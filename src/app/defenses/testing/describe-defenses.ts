import { describeIds, drawTable, joinParts, toAnchor } from '../../shared/testing/write-markdown';
import type { Activation, Defense, Origin, Scope } from '../defense';
import { describeEffects, FAMILIES, findFamily } from '../describe-defense';

/** Where Wowhead has its pages for World of Warcraft Forever. */
const WOWHEAD = 'https://www.wowhead.com/forever';

const AND_LIST = new Intl.ListFormat('en-GB', { type: 'conjunction' });

const INTRODUCTION = `# What ForeverLogs knows about what protects players

\`make defense-list\` writes this list from the files in [src/app/defenses/data](../src/app/defenses/data). Do not edit it by hand: change the file there, and run the command again. [The research report](defenses-research.md) tells where the entries come from, what is still unknown and how to add one.`;

const EXPLANATION = `## How to read the tables

- **Name:** it leads to the item or to the spell on Wowhead.
- **What it does:** the numbers are those of the highest rank, without talents. They are missing if the data of the game does not tell, such as for a talent with several ranks.
- **Who has it:** who is under the effect. This does not tell who cast it: a shield for one player can be from the player or from somebody else.
- **In the log:** the IDs that the log has for it. An ability often has another ID for its aura or its heal than for its cast.
- **Comes from:** the items, the sets and the enchantments that have it, what starts it, and the talent that it needs.
- **Evidence:** every entry comes from the data of the game. For those with "In a log", a log of a raid has it too.`;

/** The chapters of the list, in their order. */
const CHAPTERS: Readonly<Record<Origin, string>> = {
  Druid: 'Druid',
  Hunter: 'Hunter',
  Mage: 'Mage',
  Paladin: 'Paladin',
  Priest: 'Priest',
  Rogue: 'Rogue',
  Shaman: 'Shaman',
  Warlock: 'Warlock',
  Warrior: 'Warrior',
  race: 'Races',
  item: 'Items',
  set: 'Item sets',
  enchantment: 'Enchantments',
  consumable: 'Consumables',
  enemy: 'Enemies',
};

const SCOPES: Readonly<Record<Scope, string>> = {
  self: 'The user',
  ally: 'One player',
  group: 'Everybody nearby',
  attacker: 'The attacker',
  victim: 'Who gets hit',
};

const ACTIVATIONS: Readonly<Record<Activation, string>> = {
  cooldown: 'At the right moment',
  rotation: 'Again and again',
  use: 'By using it',
  proc: 'On its own',
  standing: 'Once for a long time',
  upkeep: 'For most of the fight',
  passive: 'Always there',
};

/** Tells what the site knows about what protects players, in Markdown. */
export function describeDefenses(defenses: readonly Defense[]): string {
  const origins = Object.keys(CHAPTERS) as Origin[];
  const chapters = origins.flatMap((origin) => {
    const own = defenses.filter((defense) => defense.origin === origin);
    return own.length > 0 ? [`## ${CHAPTERS[origin]}`, drawDefenses(own)] : [];
  });
  return joinParts([
    INTRODUCTION,
    drawCounts(origins, defenses),
    EXPLANATION,
    ...describeGaps(defenses),
    ...chapters,
  ]);
}

/** Counts the entries of each family, for each origin and for all of them. */
function drawCounts(origins: readonly Origin[], defenses: readonly Defense[]): string {
  const rows = origins.map((origin) => {
    const own = defenses.filter((defense) => defense.origin === origin);
    return [`[${CHAPTERS[origin]}](#${toAnchor(CHAPTERS[origin])})`, ...countFamilies(own)];
  });
  return drawTable(
    ['From', ...FAMILIES, 'All', 'In a log'],
    [...rows, ['**All**', ...countFamilies(defenses)]],
  );
}

function countFamilies(defenses: readonly Defense[]): string[] {
  const counts = FAMILIES.map(
    (family) => defenses.filter((defense) => findFamily(defense) === family).length,
  );
  const logged = defenses.filter(({ isInLogs }) => isInLogs).length;
  return [...counts, defenses.length, logged].map((count) => (count > 0 ? count.toString() : ''));
}

/** Names what the log does not show, or only in part. */
function describeGaps(defenses: readonly Defense[]): string[] {
  const silent = defenses.filter(({ casts, auras, heals }) => !casts && !auras && !heals);
  const hidden = defenses.filter(({ isHidden }) => isHidden);
  return [
    '## What the log does not show',
    `The log has nothing about these ${silent.length.toString()}, so the site never shows them: ${nameAll(silent)}.`,
    `Of these ${hidden.length.toString()}, it only tells when somebody used them, so the site cannot tell how long they lasted: ${nameAll(hidden)}.`,
  ];
}

function nameAll(defenses: readonly Defense[]): string {
  return defenses.map(({ name, origin }) => `${name} (${CHAPTERS[origin]})`).join(', ');
}

/** Lists the entries of an origin by their family and their name. */
function drawDefenses(defenses: readonly Defense[]): string {
  const place = (defense: Defense) => FAMILIES.indexOf(findFamily(defense));
  const sorted = [...defenses].sort(
    (one, other) => place(one) - place(other) || one.name.localeCompare(other.name, 'en'),
  );
  return drawTable(
    [
      ...['Name', 'Family', 'What it does', 'Who has it', 'How it starts', 'Time'],
      ...['In the log', 'Comes from', 'Evidence'],
    ],
    sorted.map(describeDefense),
  );
}

function describeDefense(defense: Defense): string[] {
  const { name, scope, activation, isInLogs, doubt } = defense;
  const page = findPage(defense);
  return [
    page ? `[${name}](${WOWHEAD}/${page})` : name,
    findFamily(defense),
    describeEffects(defense),
    SCOPES[scope],
    ACTIVATIONS[activation],
    describeTimes(defense),
    describeLogged(defense),
    describeSource(defense),
    joinLines([isInLogs ? 'In a log' : 'Game data', doubt ? `Not clear: ${doubt}` : '']),
  ];
}

function findPage({ items, casts, auras, heals, triggers }: Defense): string | undefined {
  const [item] = items ?? [];
  const [spell] = casts ?? auras ?? heals ?? triggers ?? [];
  if (item !== undefined) {
    return `item=${item.toString()}`;
  }
  return spell === undefined ? undefined : `spell=${spell.toString()}`;
}

function describeTimes({ seconds, cooldown, charges }: Defense): string {
  const uses = charges === undefined ? '' : `${charges.toString()} charge${charges > 1 ? 's' : ''}`;
  return joinLines([
    seconds === undefined ? '' : `Lasts ${describeTime(seconds)}`,
    cooldown === undefined ? '' : `Every ${describeTime(cooldown)}`,
    uses,
  ]);
}

/** In the largest unit that leaves no rest. */
function describeTime(seconds: number): string {
  if (seconds % 3600 === 0) {
    return `${(seconds / 3600).toString()} h`;
  }
  return seconds % 60 === 0 ? `${(seconds / 60).toString()} min` : `${seconds.toString()} s`;
}

/** Tells what the log has for it. A cast, its aura and its heal often share their IDs. */
function describeLogged({ casts, auras, heals, isHidden }: Defense): string {
  const kinds = [
    { kind: 'cast', ids: casts },
    { kind: 'aura', ids: isHidden ? undefined : auras },
    { kind: 'heal', ids: heals },
  ];
  const named = new Map<string, string[]>();
  for (const { kind, ids } of kinds) {
    if (ids) {
      const list = describeIds(ids);
      named.set(list, [...(named.get(list) ?? []), kind]);
    }
  }
  return joinLines(
    [...named].map(([ids, names]) => `${capitalize(AND_LIST.format(names))} ${ids}`),
  );
}

function describeSource({ items, sets, enchantments, triggers, talent }: Defense): string {
  const sources = [
    { kind: 'Item', ids: items },
    { kind: 'Set', ids: sets },
    { kind: 'Enchantment', ids: enchantments },
    { kind: 'Trigger', ids: triggers },
    { kind: 'Talent', ids: talent === undefined ? undefined : [talent] },
  ];
  return joinLines(sources.map(({ kind, ids }) => (ids ? `${kind} ${describeIds(ids)}` : '')));
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Puts each part in its own line of a cell, and leaves out the empty ones. */
function joinLines(parts: readonly string[]): string {
  return parts.filter((part) => part !== '').join('<br>');
}
