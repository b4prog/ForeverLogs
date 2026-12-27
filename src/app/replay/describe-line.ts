import type { Player } from '../combat-log/fight';
import { nameCause, spellOf } from '../fight/describe-change';
import { namePlayer } from '../fight/name-player';
import type { JournalLine } from '../mechanics/find-journal';
import { assertNever } from '../shared/assert-never';

/** If there are more players, a line only has their number. */
const MAX_NAMES = 3;

const NAME_LIST = new Intl.ListFormat('en-GB');

/** By GUID. */
type Players = ReadonlyMap<string, Player>;

/** What a line of the journal says. */
export interface LineTexts {
  /** The spell that gives the icon, or `NO_SPELL`. */
  spellId: number;
  /** What happened, such as `Blizzard`, or `Melee from Frost Warden` if no mechanic is behind a death. */
  title: string;
  /** To whom, such as `on Ilvara, hit 4 players`. Empty if it did nothing to anybody. */
  detail: string;
  /** Who died, such as `killed Ilvara`. Empty if nobody did. */
  cost: string;
}

export function describeLine(line: JournalLine, players: Players): LineTexts {
  const killed = tellAbout({ killed: line.killed }, players);
  switch (line.kind) {
    case 'mechanic': {
      const { spell, carriers, hit, interruptedBy, diedWithIt } = line;
      const others = diedWithIt.length > 0 ? `${nameAll(diedWithIt, players)} died with it` : '';
      return {
        spellId: spell.id,
        title: spell.name,
        detail: tellAbout({ on: carriers, hit, 'interrupted by': interruptedBy }, players),
        cost: [killed, others].filter((text) => text !== '').join(', and '),
      };
    }
    case 'death':
      return {
        spellId: spellOf(line.killingBlow),
        title: nameCause(line.killingBlow, players),
        detail: '',
        cost: killed,
      };
    default:
      return assertNever(line);
  }
}

/** Puts words before the names of players. Leaves out the words that are about nobody. */
function tellAbout(guids: Record<string, readonly string[]>, players: Players): string {
  return Object.entries(guids)
    .filter(([, group]) => group.length > 0)
    .map(([words, group]) => `${words} ${nameAll(group, players)}`)
    .join(', ');
}

function nameAll(guids: readonly string[], players: Players): string {
  const all = [...new Set(guids)];
  if (all.length > MAX_NAMES) {
    return `${all.length.toString()} players`;
  }
  const names = all.map((guid) => {
    const name = namePlayer(players.get(guid)?.name);
    const times = guids.filter((other) => other === guid).length;
    return times > 1 ? `${name} (${times.toString()} times)` : name;
  });
  return NAME_LIST.format(names);
}
