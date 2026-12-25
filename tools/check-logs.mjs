// Reads the combat logs of a folder with the code of the site, and lists the tries that it finds, with
// the damage of the raid. Fails if it cannot read a line, if a fight misses something or changes when
// the site stores it, or if it is too slow. Run it with `make check-logs`.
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
const { FightFinder } = await import('../src/app/combat-log/fight-finder');
const { findDamageDone } = await import('../src/app/combat-log/find-damage');
const { LogReader } = await import('../src/app/combat-log/log-reader');
const { packFight, unpackFight } = await import('../src/app/combat-log/pack-fight');
const { readLines } = await import('../src/app/combat-log/read-lines');
const { isControlledByPlayer, isPlayer } = await import('../src/app/combat-log/unit');

const folder = process.argv[2] ?? '.';
const reader = new LogReader();
/** How many times each problem was found. */
const problems = new Map();
let lines = 0;
let megabytes = 0;
let storedMegabytes = 0;
let seconds = 0;
let tries = 0;
let kills = 0;
for await (const log of glob('WoWCombatLog*.txt', { cwd: folder })) {
  console.log(log);
  const file = await openAsBlob(join(folder, log));
  megabytes += file.size / 1_000_000;
  for await (const found of findFights(file)) {
    await report(found);
  }
}

if (lines === 0) {
  console.error(`There is no combat log in ${folder}`);
  process.exit(1);
}
// The limit is not lower for a small log, because the first lines always take longer.
const limit = Math.max(1, megabytes / 100) * MAX_SECONDS_PER_100_MB;
console.log(`${lines} lines, ${megabytes.toFixed()} MB: ${tries} tries, ${kills} kills`);
console.log(`The site stores these tries in ${storedMegabytes.toFixed(1)} MB.`);
console.log(`Read in ${seconds.toFixed(1)} s. The limit is ${limit.toFixed(1)} s.`);
for (const [type, count] of reader.unreadLines) {
  problems.set(`Lines that cannot be read, of type ${type || 'unknown'}`, count);
}
for (const [problem, count] of problems) {
  console.error(`${problem}: ${count}`);
}
process.exitCode = seconds > limit || problems.size > 0 ? 1 : 0;

/** Finds the fights of a log. The clock stops while the caller works with them. */
async function* findFights(file) {
  const finder = new FightFinder();
  let start = performance.now();
  for await (const piece of readLines(file)) {
    lines += piece.length;
    const fights = piece.map((line) => finder.add(line, reader.read(line)));
    seconds += (performance.now() - start) / 1000;
    yield* fights.filter((found) => found !== undefined);
    start = performance.now();
  }
  const last = finder.finish();
  if (last) {
    yield last;
  }
}

async function report(found) {
  const { fight } = found;
  tries += 1;
  kills += fight.result === 'kill' ? 1 : 0;
  console.log(describe(fight));
  findProblems(fight).forEach(count);
  const stored = await packFight(found);
  storedMegabytes += stored.byteLength / 1_000_000;
  if (toText(await unpackFight(stored)) !== toText(fight)) {
    count('Tries that change when the site stores them');
  }
}

function count(problem) {
  problems.set(problem, (problems.get(problem) ?? 0) + 1);
}

function toText(fight) {
  return JSON.stringify({ ...fight, owners: [...fight.owners] });
}

function describe(fight) {
  const { name, startTime, endTime, result, bosses } = fight;
  const clock = new Date(startTime).toTimeString().slice(0, 5);
  const duration = Math.floor((endTime - startTime) / 1000);
  const minutes = Math.floor(duration / 60).toString();
  const time = `${minutes.padStart(2)}:${(duration % 60).toString().padStart(2, '0')}`;
  const left = bosses.map((boss) => `${boss.name} ${percentage(boss.health, boss.maxHealth)}`);
  const end = result === 'kill' ? '' : ` (${left.join(', ') || 'no boss was hurt'})`;
  const damage = findDamageDone(fight).reduce((sum, { amount }) => sum + amount, 0);
  return `  ${clock}  ${time}  ${damage.toLocaleString('en-US').padStart(9)}  ${result}  ${name}${end}`;
}

function percentage(part, total) {
  return `${Math.round((100 * part) / total)}%`;
}

function findProblems({ players, owners, events }) {
  const nameless = players.filter(({ name }) => !name);
  const unknownClasses = players.filter(({ playerClass }) => !playerClass);
  const lostHits = events.filter(
    ({ kind, source }) => kind === 'damage' && source && isLost(source, owners),
  );
  return [
    ...nameless.map(() => 'Players without a name'),
    ...unknownClasses.map(() => 'Players of a class that the site does not know'),
    ...lostHits.map(({ source }) => `Hits without a player, from ${source.name}`),
  ];
}

/** Whether a player controls the unit and the site does not know which one. */
function isLost(unit, owners) {
  return (
    isControlledByPlayer(unit) && !isPlayer(unit.guid) && !isPlayer(owners.get(unit.guid) ?? '')
  );
}
