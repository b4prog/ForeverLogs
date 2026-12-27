// Finds the combat logs of a folder, and reads their fights with the code of the site, for the other tools.
import { openAsBlob } from 'node:fs';
import { glob } from 'node:fs/promises';
import { join } from 'node:path';
import './run-typescript.mjs';

const { FightFinder } = await import('../src/app/combat-log/fight-finder');
const { LogReader } = await import('../src/app/combat-log/log-reader');
const { readLines } = await import('../src/app/combat-log/read-lines');

/** Finds the logs in a folder, and in the folders inside it. Gives where each of them is in that folder. */
export function findLogs(folder) {
  return glob('**/WoWCombatLog*.txt', { cwd: folder });
}

export async function* findFights(folder) {
  for await (const log of findLogs(folder)) {
    const [reader, finder] = [new LogReader(), new FightFinder()];
    for await (const lines of readLines(await openAsBlob(join(folder, log)))) {
      const found = lines.map((line) => finder.add(line, reader.read(line)));
      yield* found.flatMap((each) => each?.fight ?? []);
    }
    const last = finder.finish();
    if (last) {
      yield last.fight;
    }
  }
}
