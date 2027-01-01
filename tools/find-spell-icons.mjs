// Adds the spells in the fights of a folder of combat logs, and those of the catalog of defenses, to the list of icons of
// the site. It asks Wowhead for the name of each icon that the list does not have yet, and sends nothing but the ID of
// the spell. The list has no picture, and nothing else from a log. Run it with `make spell-icons`.
import console from 'node:console';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';
import { findFights } from './find-fights.mjs';
import './run-typescript.mjs';
const { findAuras } = await import('../src/app/combat-log/find-auras');
const { DEFENSES } = await import('../src/app/defenses/defenses');
const { askForIcon } = await import('../src/app/spell-icon/wowhead');

const LIST = join(import.meta.dirname, '../src/app/spell-icon/spell-icons.json');

/** How many spells it asks for at the same time. More of them would not be fair to Wowhead. */
const AT_ONCE = 6;

const folder = process.argv[2] ?? '.';
const icons = new Map(Object.entries(JSON.parse(await readFile(LIST, 'utf8'))));
const spells = await findSpells();
const unknown = [...spells].filter((id) => !icons.has(id.toString()));
const withoutIcon = [];
console.log(
  `${spells.size} spells in the fights of ${folder} and in the catalog of defenses, ${unknown.length} of them new`,
);
const queue = unknown.values();
// Waits for all of them even if one fails, or the list would not get what the others still find.
const results = await Promise.allSettled(Array.from({ length: AT_ONCE }, () => askForAll(queue)));
const failure = results.find(({ status }) => status === 'rejected');
if (failure) {
  console.error(
    'Wowhead did not answer. Run this again later for the other spells.',
    failure.reason,
  );
  process.exitCode = 1;
}
const sorted = [...icons].sort(([id], [other]) => Number(id) - Number(other));
await writeFile(LIST, `${JSON.stringify(Object.fromEntries(sorted), null, 2)}\n`);
console.log(`The list has ${icons.size} spells.`);
if (withoutIcon.length > 0) {
  console.log(`Wowhead has no icon for: ${withoutIcon.join(', ')}`);
}

/** Takes spells from a queue that others take from too. */
async function askForAll(queue) {
  for (const id of queue) {
    const icon = await askForIcon(id);
    if (icon) {
      icons.set(id.toString(), icon);
    } else {
      withoutIcon.push(id);
    }
  }
}

/** Finds the IDs of the spells that the site can show. */
async function findSpells() {
  const found = new Set(
    DEFENSES.flatMap(({ casts = [], auras = [], heals = [] }) => [...casts, ...auras, ...heals]),
  );
  for await (const fight of findFights(folder)) {
    const spells = [
      ...fight.events.flatMap((event) => Object.values(event).filter(isSpell)),
      ...findAuras(fight).map(({ spell }) => spell),
    ];
    spells.forEach(({ id }) => found.add(id));
  }
  return found;
}

/** Nothing else in an event has an ID and a school. */
function isSpell(value) {
  return typeof value === 'object' && value !== null && 'id' in value && 'school' in value;
}
