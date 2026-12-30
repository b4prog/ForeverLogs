import type { Player } from '../combat-log/fight';
import type { Death } from '../combat-log/find-deaths';
import { nameCause, spellOf } from '../fight/describe-change';
import { classColor, namePlayer } from '../fight/name-player';
import type { JournalLine } from '../mechanics/find-journal';
import { assertNever } from '../shared/assert-never';

/** A line names all players. If there are more than this, it also has their number, because nobody counts them. */
const MAX_UNCOUNTED = 3;

const NAME_LIST = new Intl.ListFormat('en-GB');

/** By GUID. */
export type Players = ReadonlyMap<string, Player>;

/** A part of a text: the name of a player, or the words between names. */
export interface TextPart {
  text: string;
  /** The color of the class of the player, as CSS has it. Missing for words, and if the log does not tell the class. */
  color?: string;
}

/** What a line of the journal says. */
export interface LineTexts {
  /** The spell that gives the icon, or `NO_SPELL`. */
  spellId: number;
  /** What happened, such as `Blizzard`, or `Melee from Frost Warden` if no mechanic is behind a death. */
  title: string;
  /** To whom, such as `on Ilvara, hit Bram and Corwin`. Empty if it did nothing to anybody. */
  detail: readonly TextPart[];
  /** Who died, such as `killed Ilvara`. Empty if nobody did. */
  cost: readonly TextPart[];
}

export function describeLine(line: JournalLine, players: Players): LineTexts {
  const killed = tellAbout({ killed: line.killed.map(playerOf) }, players);
  switch (line.kind) {
    case 'mechanic': {
      const { spell, carriers, hit, interruptedBy, diedWithIt } = line;
      const others = nameAll(diedWithIt.map(playerOf), players);
      return {
        spellId: spell.id,
        title: spell.name,
        detail: tellAbout({ on: carriers, hit, 'interrupted by': interruptedBy }, players),
        cost: joinTexts([killed, addWords(others, 'died with it')], ', and '),
      };
    }
    case 'death':
      return {
        spellId: spellOf(line.killingBlow),
        title: nameCause(line.killingBlow, players),
        detail: [],
        cost: killed,
      };
    default:
      return assertNever(line);
  }
}

function playerOf({ player }: Death): string {
  return player;
}

/** Puts words before the names of players. Leaves out the words that are about nobody. */
function tellAbout(guids: Record<string, readonly string[]>, players: Players): TextPart[] {
  const texts = Object.entries(guids).map(([words, group]) =>
    group.length > 0 ? [{ text: `${words} ` }, ...nameAll(group, players)] : [],
  );
  return joinTexts(texts, ', ');
}

function addWords(names: readonly TextPart[], words: string): readonly TextPart[] {
  return names.length > 0 ? [...names, { text: ` ${words}` }] : [];
}

/** Leaves out the texts that are empty. */
function joinTexts(texts: readonly (readonly TextPart[])[], separator: string): TextPart[] {
  return texts
    .filter((parts) => parts.length > 0)
    .flatMap((parts, index) => (index > 0 ? [{ text: separator }, ...parts] : parts));
}

/** The whole raid needs no names. */
function nameAll(guids: readonly string[], players: Players): TextPart[] {
  const all = [...new Set(guids)];
  const names = NAME_LIST.formatToParts(all).flatMap(({ type, value }) =>
    type === 'element' ? nameOne(value, guids, players) : [{ text: value }],
  );
  if (all.length <= MAX_UNCOUNTED) {
    return names;
  }
  const count = `${all.length.toString()} players`;
  return all.length === players.size
    ? [{ text: `all ${count}` }]
    : [{ text: `${count} (` }, ...names, { text: ')' }];
}

function nameOne(guid: string, guids: readonly string[], players: Players): TextPart[] {
  const player = players.get(guid);
  const name = { text: namePlayer(player?.name), color: classColor(player?.playerClass) };
  const times = guids.filter((other) => other === guid).length;
  return times > 1 ? [name, { text: ` (${times.toString()} times)` }] : [name];
}
