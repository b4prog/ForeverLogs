// Compares what the site knows about the bosses with the fights of some logs, for `check-logs.mjs`.
import './run-typescript.mjs';

const { findTracks } = await import('../src/app/combat-log/find-tracks');
const { formatTime } = await import('../src/app/fight/time-range');
const { findOccurrences } = await import('../src/app/mechanics/find-occurrences');
const { findPhases } = await import('../src/app/mechanics/find-phases');
const { findPlayerHits } = await import('../src/app/mechanics/find-player-hits');
const { KNOWN_BOSSES } = await import('../src/app/mechanics/known-bosses');
const { findTargets, hasOldDirection, measureEdge, measureFit } =
  await import('../src/app/mechanics/testing/measure-area');

/** The size of an area is wrong if less of the hits are inside, or less of the other players outside. */
const MIN_PART = 0.9;

/** It is too large if less of the hits are close to its edge. */
const MIN_PART_AT_EDGE = 0.05;

/** With fewer hits or fewer other players, nothing tells whether a size is right. */
const MIN_PLAYERS = 10;

export class MechanicsCheck {
  /** What the logs have about the mechanics of each boss, by the ID of the encounter. */
  #findings = new Map();

  /** The phases of each try against a boss that has some, by the ID of the encounter. */
  #phases = new Map();

  /** Does nothing for a boss that the site does not know. */
  add(fight) {
    const boss = KNOWN_BOSSES.get(fight.encounterId);
    if (!boss) {
      return;
    }
    const findings = this.#findings.get(fight.encounterId) ?? boss.mechanics.map(createFinding);
    this.#findings.set(fight.encounterId, findings);
    if (boss.phases) {
      const tries = this.#phases.get(fight.encounterId) ?? [];
      this.#phases.set(fight.encounterId, [...tries, findPhases(fight, boss)]);
    }
    const tracks = findTracks(fight);
    const occurrences = findOccurrences(fight, boss);
    const hits = findPlayerHits(fight, boss);
    for (const finding of findings) {
      const found = occurrences.filter(({ mechanic }) => mechanic === finding.mechanic);
      finding.count += found.filter(({ isStopped }) => !isStopped).length;
      // The names in this repository are in English, and the log tells its language with the name of the boss.
      if (fight.name === boss.name) {
        finding.names.push(...found.flatMap(findNames));
      }
      for (const { area, targets } of finding.sizes) {
        const known = found.filter(
          (occurrence) => !(area.isBehind && hasOldDirection(tracks, occurrence, hits)),
        );
        known.forEach((occurrence) => {
          targets.push(...findTargets(tracks, occurrence, area, occurrences));
        });
      }
    }
  }

  /**
   * Lists how often each mechanic happened, with the sizes, when each phase started, and the bosses that the logs
   * do not have.
   */
  describe() {
    const missing = [...KNOWN_BOSSES].filter(([encounterId]) => !this.#findings.has(encounterId));
    return [
      'How often each mechanic happened, and how well its size tells whom it hit:',
      ...[...this.#findings].flatMap(([encounterId, findings]) => [
        `  ${KNOWN_BOSSES.get(encounterId).name}${describeSource(encounterId)}${describeLanguage(findings)}`,
        ...findings.flatMap(({ mechanic, count, sizes }) => [
          `${count.toString().padStart(7)}  ${mechanic.name}`,
          ...sizes.map((size) => `         ${describeSize(size)}`),
        ]),
      ]),
      ...[...this.#phases].flatMap(([encounterId, tries]) => [
        `When each phase of ${KNOWN_BOSSES.get(encounterId).name} started, and in how many tries:`,
        ...describePhases(tries),
      ]),
      `Without a try in these logs: ${missing.map(([, { name }]) => name).join(', ') || 'none'}`,
    ];
  }

  /** Gives each problem with how many times it was found. */
  findProblems() {
    return [...this.#findings].flatMap(([encounterId, findings]) => {
      const { name } = KNOWN_BOSSES.get(encounterId);
      return findings.flatMap((finding) => [
        ...findWrongNames(finding, name),
        ...findWrongSizes(finding, name),
      ]);
    });
  }
}

/** Lists the phases in the order of time. One that comes back in a try has a line for each time. */
function describePhases(tries) {
  const groups = Map.groupBy(
    tries.flatMap(numberPhases),
    ({ name, number }) => `${name} ${number}`,
  );
  return [...groups.values()]
    .map((group) => ({ name: group[0].name, starts: group.map(({ from }) => from / 1000) }))
    .sort((one, other) => Math.min(...one.starts) - Math.min(...other.starts))
    .map(({ name, starts }) => {
      const [first, last] = [Math.min(...starts), Math.max(...starts)].map(formatTime);
      const range = first === last ? first : `${first} to ${last}`;
      return `${starts.length.toString().padStart(7)}  ${name}: ${range}`;
    });
}

/** Gives each phase of a try a number: 1 for the first Moon and 2 for the second one, whatever came in between. */
function numberPhases(phases) {
  return phases.map((phase, index) => {
    const before = phases.slice(0, index).filter(({ name }) => name === phase.name);
    return { ...phase, number: before.length + 1 };
  });
}

/** The logs now have what the guides could not tell. `AGENTS.md` says what to do then. */
function describeSource(encounterId) {
  return KNOWN_BOSSES.get(encounterId).isFromGuides ? ', known only from guides until now' : '';
}

/** Nobody should take a missing complaint about the names for a proof that they are right. */
function describeLanguage(findings) {
  const hasNames = findings.some(({ names }) => names.length > 0);
  return hasNames ? '' : ', without an English name in these logs to compare';
}

function createFinding(mechanic) {
  const sizes = (mechanic.areas ?? []).map((area) => ({ area, targets: [] }));
  return { mechanic, count: 0, names: [], sizes };
}

/**
 * Finds what the log calls the spells of the signal, or those of the hits if there is no signal. A pool that hurts
 * has the name of its hits too, because its signal is another mechanic. It gives each name once, also if several hits
 * of this time have it.
 */
function findNames({ mechanic, spell, hits }) {
  const { signal, hits: own } = mechanic;
  const spells = (signal?.kind === 'pool' ? (own ?? signal.spells) : signal?.spells) ?? own ?? [];
  const found = [spell, ...hits.map((hit) => hit.spell)].filter(({ id }) => spells.includes(id));
  return [...new Set(found.map(({ name }) => name))];
}

function findWrongNames({ mechanic, names }, boss) {
  const wrong = names.filter((name) => name !== mechanic.name);
  const others = [...new Set(wrong)].join(' or ');
  return wrong.length > 0
    ? [[`Times that ${mechanic.name} of ${boss} is called ${others}`, wrong.length]]
    : [];
}

function findWrongSizes({ mechanic, sizes }, boss) {
  return sizes
    .filter(isWrong)
    .map(({ area, targets }) => [
      `Hits that do not agree with the size of ${mechanic.name} of ${boss}, ${describeArea(area)}`,
      countTargets(targets).hits,
    ]);
}

function isWrong({ area, targets }) {
  const { inside, outside } = measureFit(area, targets);
  const isTooLarge = measureEdge(area, targets) < MIN_PART_AT_EDGE;
  return canTell(targets) && (Math.min(inside, outside) < MIN_PART || isTooLarge);
}

function canTell(targets) {
  const { hits, others } = countTargets(targets);
  return Math.min(hits, others) >= MIN_PLAYERS;
}

function countTargets(targets) {
  const hits = targets.filter(({ isHit }) => isHit).length;
  return { hits, others: targets.length - hits };
}

function describeSize({ area, targets }) {
  const { hits, others } = countTargets(targets);
  if (!canTell(targets)) {
    return `${describeArea(area)}: too few to tell, with ${hits} hit and ${others} not`;
  }
  const { inside, outside } = measureFit(area, targets);
  return [
    `${describeArea(area)}: ${toPercent(inside)} of ${hits} hits inside`,
    `${toPercent(measureEdge(area, targets))} close to the edge`,
    `${toPercent(outside)} of ${others} others outside`,
  ].join(', ');
}

function toPercent(part) {
  return `${Math.floor(100 * part)}%`;
}

function describeArea(area) {
  if (area.kind === 'cone') {
    const side = area.isBehind ? ' behind' : '';
    return `up to ${area.reach} yards${side} and ${area.angle}° to each side`;
  }
  const middle = area.around ? ` around the ${area.around}` : '';
  return `up to ${area.radius} yards${middle}${area.isOnlyAtEnd ? ' at the end' : ''}`;
}
