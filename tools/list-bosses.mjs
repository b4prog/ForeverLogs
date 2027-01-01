// Writes the list of what the site knows about each boss, from the files of the bosses. With `--check`, it only tells
// whether that list is up to date. Run it with `make boss-list` or `make boss-list-check`.
import { readdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import './run-typescript.mjs';
import { writeList } from './write-list.mjs';

const { KNOWN_BOSSES } = await import('../src/app/mechanics/known-bosses');
const { describeBosses } = await import('../src/app/mechanics/testing/describe-bosses');

/** Where the files of the bosses are, from the folder of this file and also from that of the list. */
const BOSSES = '../src/app/mechanics';

/** What the game calls each raid, by the folder that has the files of its bosses. */
const RAIDS = new Map([
  ['barrow-deeps', 'Barrow Deeps'],
  ['hyjal-summit', 'Hyjal Summit'],
  ['onyxias-lair', "Onyxia's Lair"],
]);

await writeList('docs/boss-mechanics.md', describeBosses(await findRaids()), {
  content: `${KNOWN_BOSSES.size} bosses`,
  command: 'make boss-list',
});

/** Finds the bosses of each raid. Fails if there is one that the list would not have. */
async function findRaids() {
  const raids = await Promise.all(
    [...RAIDS].map(async ([folder, name]) => ({ name, bosses: await findBosses(folder) })),
  );
  const listed = new Set(raids.flatMap(({ bosses }) => bosses.map(({ boss }) => boss)));
  const missing = [...KNOWN_BOSSES.values()].filter((boss) => !listed.has(boss));
  if (missing.length > 0) {
    const names = missing.map(({ name }) => name).join(', ');
    throw new Error(`RAIDS in tools/list-bosses.mjs does not have the folder of ${names}`);
  }
  return raids;
}

/** Finds the bosses that have their file in a folder, in the order of `KNOWN_BOSSES`. */
async function findBosses(folder) {
  const files = new Map();
  for (const file of await readdir(join(import.meta.dirname, BOSSES, folder))) {
    // The folder can also have tests, and files that the computer puts there.
    if (/^[^.]+\.ts$/.test(file)) {
      const found = await import(`${BOSSES}/${folder}/${basename(file, '.ts')}`);
      Object.values(found).forEach((boss) => files.set(boss, `${BOSSES}/${folder}/${file}`));
    }
  }
  return [...KNOWN_BOSSES].flatMap(([encounterId, boss]) => {
    const file = files.get(boss);
    return file ? { encounterId, boss, file } : [];
  });
}
