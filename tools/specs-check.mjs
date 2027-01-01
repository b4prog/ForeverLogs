// Compares what the site knows about the specializations with the players of some logs, for `check-logs.mjs`.
import './run-typescript.mjs';

const { KNOWN_BOSSES } = await import('../src/app/mechanics/known-bosses');
const { analyzePlayer, findAbility } = await import('../src/app/player-analysis/analyze-player');
const { ELIXIRS, FLASKS, FOODS } = await import('../src/app/player-analysis/consumables');
const { FightRecord } = await import('../src/app/player-analysis/fight-record');
const { findSpec } = await import('../src/app/player-analysis/find-spec');
const { KNOWN_SPECS } = await import('../src/app/player-analysis/known-specs');
const { listAbilities } = await import('../src/app/player-analysis/testing/list-abilities');

/** In milliseconds. In a shorter try, a single mistake changes the results a lot. */
const MIN_DURATION = 60_000;

const RATINGS = ['good', 'fair', 'poor'];

/** Which parts of the players have a result up to each of the values that a line has. */
const QUARTERS = [0.25, 0.5, 0.75];

export class SpecsCheck {
  /** What the logs have about each specialization. It has no players if they only have it in short tries. */
  #findings = new Map();

  /** All that English logs call each spell, by its ID. An update of the game can change a name. */
  #names = new Map();

  add(fight) {
    // The names in this repository are in English, and the log tells its language with the name of the boss.
    if (fight.name === KNOWN_BOSSES.get(fight.encounterId)?.name) {
      // Players eat and drink before the pull, so the events of the fight can miss the effects of that.
      const spells = [...fight.auras, ...fight.events].flatMap(({ spell }) => spell ?? []);
      spells.forEach(({ id, name }) => addTo(this.#names, id, name));
    }
    this.#analyze(new FightRecord(fight));
  }

  #analyze(raid) {
    for (const { guid } of raid.fight.players) {
      const spec = findSpec(raid, guid);
      if (spec) {
        const finding = this.#findings.get(spec) ?? createFinding(spec);
        this.#findings.set(spec, finding);
        if (raid.duration >= MIN_DURATION) {
          finding.players.push(guid);
          analyzePlayer(raid, guid, spec).forEach((result) => {
            finding.results.get(result.check)?.push(result);
          });
        }
      }
    }
  }

  /** Lists how the results of each check spread, and the specializations that the logs do not have. */
  describe() {
    const missing = KNOWN_SPECS.filter((spec) => !this.#findings.has(spec));
    return [
      'How often each check had a result, how good it was, and the first, second and third quartile:',
      ...KNOWN_SPECS.flatMap((spec) => this.#describeSpec(spec)),
      `Without a player in these logs: ${missing.map(nameSpec).join(', ') || 'none'}`,
    ];
  }

  #describeSpec(spec) {
    const finding = this.#findings.get(spec);
    if (!finding) {
      return [];
    }
    const { players, results } = finding;
    const lines = [...results].map(([check, found]) => describeResults(check, found));
    return [
      `  ${nameSpec(spec)}: ${countPlayers(players)}${describeSource(spec)}`,
      ...(players.length > 0 ? lines : []),
    ];
  }

  /** Gives each problem with the number of spells that have it. */
  findProblems() {
    const problems = new Map();
    for (const [id, name] of listNames()) {
      const others = [...(this.#names.get(id) ?? [])].filter((other) => other !== name);
      others.forEach((other) => {
        addTo(problems, `Spells that a log calls ${other} instead of ${name}`, id);
      });
    }
    return new Map([...problems].map(([problem, ids]) => [problem, ids.size]));
  }
}

/** Gives the ID of each spell that the analysis knows, with its name. Several specializations can have the same. */
function listNames() {
  const abilities = KNOWN_SPECS.flatMap(({ checks, form }) => [
    ...checks.flatMap(listAbilities),
    ...(form ? [form] : []),
  ]);
  const spells = abilities
    .filter(({ hasOtherNames }) => !hasOtherNames)
    .flatMap(({ name, ids }) => ids.map((id) => [id, name]));
  return [...spells, ...FOODS, ...FLASKS, ...ELIXIRS];
}

/** Adds something to the set that a map has for this key. */
function addTo(map, key, value) {
  map.set(key, (map.get(key) ?? new Set()).add(value));
}

function createFinding({ checks }) {
  return { players: [], results: new Map(checks.map((check) => [check, []])) };
}

function nameSpec({ playerClass, tree, role }) {
  return `${tree} ${playerClass} (${role})`;
}

/** Many tries of the same few players tell less about a goal than those of many. */
function countPlayers(players) {
  if (players.length === 0) {
    return 'only in tries under a minute';
  }
  const count = new Set(players).size;
  return `${players.length} times, by ${count === 1 ? '1 player' : `${count} players`}`;
}

/** The logs now have what the guides could not tell. `AGENTS.md` says what to do then. */
function describeSource({ isFromGuides }) {
  return isFromGuides ? ', known only from guides until now' : '';
}

function describeResults(check, results) {
  const values = results.map(({ value }) => value).sort((one, other) => one - other);
  const count = results.length.toString().padStart(7);
  const cells = [
    ...RATINGS.map((rating) => describePart(results, rating)),
    ...QUARTERS.map((part) => (values[Math.floor(part * values.length)] ?? 0).toFixed(2)),
  ];
  const numbers = results.length > 0 ? cells.join('  ') : '';
  return `${count}  ${numbers.padEnd(48)}  ${nameCheck(check)}`;
}

/** Leaves room for it if the site does not rate the results. */
function describePart(results, rating) {
  const count = results.filter((result) => result.rating === rating).length;
  const part = `${Math.round((100 * count) / results.length)}% ${rating}`;
  return results.some((result) => result.rating) ? part.padStart(9) : ' '.repeat(9);
}

function nameCheck(check) {
  const subject = findAbility(check)?.name ?? check.resource ?? '';
  return `${check.kind} ${subject}`.trim();
}
