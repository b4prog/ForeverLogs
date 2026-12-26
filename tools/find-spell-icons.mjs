// Adds the spells in the fights of a folder of combat logs to the list of icons of the site. It asks
// Wowhead for the name of each icon that the list does not have yet, and sends nothing but the ID of the
// spell. The list has no picture, and nothing else from a log. Run it with `make spell-icons`.
import console from 'node:console';
import { openAsBlob } from 'node:fs';
import { glob, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';
import './run-typescript.mjs';
const { FightFinder } = await import('../src/app/combat-log/fight-finder');
const { findAuras } = await import('../src/app/combat-log/find-auras');
const { LogReader } = await import('../src/app/combat-log/log-reader');
const { readLines } = await import('../src/app/combat-log/read-lines');
const { askForIcon } = await import('../src/app/spell-icon/wowhead');

const LIST = join(import.meta.dirname, '../src/app/spell-icon/spell-icons.json');

/** How many spells it asks for at the same time. More of them would not be fair to Wowhead. */
const AT_ONCE = 6;

const folder = process.argv[2] ?? '.';
const icons = new Map(Object.entries(JSON.parse(await readFile(LIST, 'utf8'))));
const spells = await findSpells();
const unknown = [...spells].filter((id) => !icons.has(id.toString()));
const withoutIcon = [];
console.log(`${spells.size} spells in the fights of ${folder}, ${unknown.length} of them new`);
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
  const found = new Set();
  for await (const log of glob('WoWCombatLog*.txt', { cwd: folder })) {
    for await (const fight of findFights(await openAsBlob(join(folder, log)))) {
      const spells = [
        ...fight.events.flatMap((event) => Object.values(event).filter(isSpell)),
        ...findAuras(fight).map(({ spell }) => spell),
      ];
      spells.forEach(({ id }) => found.add(id));
    }
  }
  return found;
}

async function* findFights(file) {
  const [reader, finder] = [new LogReader(), new FightFinder()];
  for await (const lines of readLines(file)) {
    const found = lines.map((line) => finder.add(line, reader.read(line)));
    yield* found.flatMap((each) => each?.fight ?? []);
  }
  const last = finder.finish();
  if (last) {
    yield last.fight;
  }
}

/** Nothing else in an event has an ID and a school. */
function isSpell(value) {
  return typeof value === 'object' && value !== null && 'id' in value && 'school' in value;
}
