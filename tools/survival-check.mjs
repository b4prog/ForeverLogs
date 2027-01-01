// Compares the survivability view with the other views of the same fights, and its catalog with the spells of some logs,
// for `check-logs.mjs`.
import './run-typescript.mjs';

const { findDamageTaken } = await import('../src/app/combat-log/find-damage');
const { findDeaths } = await import('../src/app/combat-log/find-deaths');
const { findHealingTaken } = await import('../src/app/combat-log/find-healing');
const { DEFENSES } = await import('../src/app/defenses/defenses');
const { KNOWN_BOSSES } = await import('../src/app/mechanics/known-bosses');
const { findTankBusters } = await import('../src/app/mechanics/find-tank-busters');
const { findTanks } = await import('../src/app/survival-analysis/find-tanks');
const { SurvivalRecord } = await import('../src/app/survival-analysis/survival-record');

/** A tank buster takes at least this part of the health of most tanks whom it hits. */
const MIN_PART_OF_HEALTH = 0.2;

/** An enemy aims a spell at the tank if more than this part of its hits are on a tank. */
const MIN_PART_ON_TANKS = 0.5;

/** With fewer hits, nothing tells how hard a spell hits. */
const MIN_HITS = 5;

/** Which of the IDs of a defense an event can have. */
const FIELDS = new Map([
  ['aura', 'auras'],
  ['heal', 'heals'],
  ['cast', 'casts'],
]);

export class SurvivalCheck {
  /** How many players have each problem. */
  #problems = new Map();

  /** The IDs of the spells that the logs have, by the field of a defense that has such an ID. */
  #seen = new Map([...FIELDS.values()].map((field) => [field, new Set()]));

  /** All that English logs call each spell, by its ID. */
  #names = new Map();

  /** What hit the players in the fights against each known boss, by the ID of the encounter and that of the spell. */
  #hits = new Map();

  add(fight) {
    this.#readSpells(fight);
    const record = new SurvivalRecord(fight);
    const [damage, healing, deaths] = [
      addUp(findDamageTaken(fight), 'player'),
      addUp(findHealingTaken(fight), 'player'),
      Map.groupBy(findDeaths(fight), ({ player }) => player),
    ];
    const tanks = new Set(findTanks(record.record));
    for (const { guid } of fight.players) {
      const survival = record.findPlayer(guid);
      const { impacts, recoveries, covers, lives, dead } = survival;
      const hits = impacts.filter(({ isAfterEnd }) => !isAfterEnd);
      // What shields absorbed is healing in the table, and a part of the hit here.
      const shields = hits.flatMap((hit) => hit.shields);
      const died = deaths.get(guid)?.length ?? 0;
      this.#count('damage taken', addUp(hits) !== (damage.get(guid) ?? 0));
      this.#count('healing taken', addUp([...recoveries, ...shields]) !== (healing.get(guid) ?? 0));
      this.#count('deaths', survival.deaths.length !== died || dead.length !== died);
      this.#count('lives', lives.length < Math.max(1, died));
      this.#count('shields', covers.some(missesShield));
      this.#readHits(fight, survival, tanks.has(guid));
    }
  }

  #count(problem, isThere) {
    if (isThere) {
      const text = `Players whose survivability has other ${problem} than the log`;
      this.#problems.set(text, (this.#problems.get(text) ?? 0) + 1);
    }
  }

  #readSpells({ name, encounterId, auras, events }) {
    // The names in this repository are in English, and the log tells its language with the name of the boss.
    const isEnglish = name === KNOWN_BOSSES.get(encounterId)?.name;
    for (const { kind = 'aura', spell } of [...auras, ...events]) {
      if (spell && FIELDS.has(kind)) {
        this.#seen.get(FIELDS.get(kind)).add(spell.id);
      }
      if (spell && isEnglish) {
        this.#names.set(spell.id, (this.#names.get(spell.id) ?? new Set()).add(spell.name));
      }
    }
  }

  #readHits({ encounterId }, { impacts, samples }, isTank) {
    const spells = this.#hits.get(encounterId) ?? new Map();
    this.#hits.set(encounterId, spells);
    for (const { spell, amount, avoidedBy, index } of impacts) {
      if (spell && !avoidedBy) {
        const hits = spells.get(spell.id) ?? { name: spell.name, onOthers: 0, parts: [] };
        spells.set(spell.id, hits);
        const max = samples.findLast((sample) => sample.max && sample.index <= index)?.max;
        if (isTank && max) {
          hits.parts.push(amount / max);
        }
        hits.onOthers += isTank ? 0 : 1;
      }
    }
  }

  /** Lists what the catalog can learn from these logs. */
  describe() {
    const confirmed = DEFENSES.filter((defense) => !defense.isInLogs && this.#isSeen(defense));
    const busters = [...this.#hits].flatMap(([encounterId, spells]) => {
      const known = findTankBusters(KNOWN_BOSSES.get(encounterId));
      return [...spells]
        .filter(([id, hits]) => isTankBuster(hits) && !known.has(id))
        .map(([id, { name }]) => `${id} ${name}`);
    });
    return [
      `Defenses that these logs confirm, but that have no \`isInLogs\`: ${listAll(confirmed.map(({ key }) => key))}`,
      `Spells that hit like a tank buster, but are not in \`tankBusters\`: ${listAll(busters)}`,
    ];
  }

  #isSeen(defense) {
    return [...this.#seen].some(([field, ids]) => defense[field]?.some((id) => ids.has(id)));
  }

  /** Gives each problem with how many times it was found. */
  findProblems() {
    return [...this.#problems, ...this.#findWrongNames(), ...this.#findWrongBusters()];
  }

  /** A spell with another name than in the catalog is most likely another spell. */
  #findWrongNames() {
    return DEFENSES.flatMap(({ key, name, spellNames = [], ...defense }) => {
      const ids = new Set([...FIELDS.values()].flatMap((field) => defense[field] ?? []));
      return [...ids].flatMap((id) =>
        [...(this.#names.get(id) ?? [])]
          .filter((found) => found !== name && !spellNames.includes(found))
          .map((found) => [`Spells of the defense ${key} that a log calls ${found}`, 1]),
      );
    });
  }

  #findWrongBusters() {
    return [...this.#hits].flatMap(([encounterId, spells]) =>
      [...findTankBusters(KNOWN_BOSSES.get(encounterId))].flatMap((id) => {
        const hits = spells.get(id);
        return hits && hits.parts.length >= MIN_HITS && !isTankBuster(hits)
          ? [[`Hits of ${hits.name} that are not like those of a tank buster`, hits.parts.length]]
          : [];
      }),
    );
  }
}

/** Adds up the amounts of some hits, all of them or by what they have in this field. */
function addUp(hits, field) {
  if (!field) {
    return hits.reduce((sum, { amount }) => sum + amount, 0);
  }
  const groups = Map.groupBy(hits, (hit) => hit[field]);
  return new Map([...groups].map(([key, group]) => [key, addUp(group)]));
}

/** Whether a shield absorbed a part of a hit, but is not among what was active then. */
function missesShield({ impact, active }) {
  return impact.shields.some(
    ({ shield, source }) =>
      !active.some(
        ({ influence: { span } }) =>
          span.spell.id === shield.id && span.source?.guid === source?.guid,
      ),
  );
}

function isTankBuster({ onOthers, parts }) {
  const middle = parts.toSorted((one, other) => one - other)[Math.floor(parts.length / 2)] ?? 0;
  const isAtTank = parts.length / (parts.length + onOthers) > MIN_PART_ON_TANKS;
  return parts.length >= MIN_HITS && isAtTank && middle >= MIN_PART_OF_HEALTH;
}

function listAll(names) {
  return names.join(', ') || 'none';
}
