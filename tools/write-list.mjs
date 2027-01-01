// Writes a list in `docs/` that comes from the code of the site.
import console from 'node:console';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';
import { format, resolveConfig } from 'prettier';

/**
 * Writes the text to the list, whose path starts at the folder of the project. If the tool runs with `--check`, this only
 * tells whether the list is up to date. `content` names what it has, and `command` is what writes it again.
 */
export async function writeList(list, text, { content, command }) {
  const path = join(import.meta.dirname, '..', list);
  // The settings are those of `make format-check`, which also looks at the list.
  const options = await resolveConfig(path, { editorconfig: true });
  const formatted = await format(text, { ...options, filepath: path });
  if (!process.argv.includes('--check')) {
    await writeFile(path, formatted);
    console.log(`${list} has ${content}`);
  } else if ((await readFile(path, 'utf8').catch(() => '')) === formatted) {
    console.log(`${list} is up to date`);
  } else {
    console.error(`${list} is out of date. Write it again with: ${command}`);
    process.exitCode = 1;
  }
}
