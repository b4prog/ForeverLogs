// Reads the combat logs of a folder with the code of the site. Fails if it cannot read a line, or if
// it is too slow. Run it with `make check-logs`.
import console from 'node:console';
import { openAsBlob } from 'node:fs';
import { glob } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import process from 'node:process';

/** If TypeScript cannot keep below this, the reader needs a faster language. */
const MAX_SECONDS_PER_100_MB = 3;

// Node runs TypeScript, but does not guess the extension that the imports of the site leave out.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (/^\.{1,2}\/[^.]+$/.test(specifier)) {
      return { ...nextResolve(`${specifier}.ts`, context), format: 'module-typescript' };
    }
    return nextResolve(specifier, context);
  },
});
const { LogReader } = await import('../src/app/combat-log/log-reader');
const { readLines } = await import('../src/app/combat-log/read-lines');

const folder = process.argv[2] ?? '.';
const reader = new LogReader();
let lines = 0;
let megabytes = 0;
let seconds = 0;
for await (const log of glob('WoWCombatLog*.txt', { cwd: folder })) {
  const file = await openAsBlob(join(folder, log));
  const start = performance.now();
  for await (const piece of readLines(file)) {
    lines += piece.length;
    piece.forEach((line) => reader.read(line));
  }
  seconds += (performance.now() - start) / 1000;
  megabytes += file.size / 1_000_000;
}

if (lines === 0) {
  console.error(`There is no combat log in ${folder}`);
  process.exit(1);
}
// The limit is not lower for a small log, because the first lines always take longer.
const limit = Math.max(1, megabytes / 100) * MAX_SECONDS_PER_100_MB;
console.log(`${lines} lines, ${megabytes.toFixed()} MB`);
console.log(`Read in ${seconds.toFixed(1)} s. The limit is ${limit.toFixed(1)} s.`);
for (const [type, count] of reader.unreadLines) {
  console.error(`Lines that cannot be read: ${count} of type ${type || 'unknown'}`);
}
process.exitCode = seconds > limit || reader.unreadLines.size > 0 ? 1 : 0;
