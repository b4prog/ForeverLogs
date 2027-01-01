// Lists what the logs of a folder have about spells that the catalog of defenses does not know: each with its ID, and how
// often the log has which event about it. It never prints the name of a player or of a creature. Run it with
// `make unknown-effects`, or with `make unknown-effects FIND=aegis` for the spells with this text in their name.
import console from 'node:console';
import process from 'node:process';
import { findFights } from './find-fights.mjs';
import './run-typescript.mjs';

const { isFriendly, isPlayer } = await import('../src/app/combat-log/unit');
const { DEFENSES, DEFENSE_INDEX } = await import('../src/app/defenses/defenses');

/** Something that the log can have about a spell, in the order of the list. What comes first protects most likely. */
const GROUPS = [
  'Shields that absorbed damage of players',
  'Auras that players got from friends or from themselves',
  'Heals on players',
  'Auras that players got from enemies',
  'Auras that enemies got from players',
  'Casts of players without anything of the above',
];
const [SHIELDS, FRIENDLY_AURAS, HEALS, HOSTILE_AURAS, DEBUFFS, CASTS] = GROUPS;

const [folder = '.', text = ''] = process.argv.slice(2);
/** What starts a defense is no gap in the catalog, although it protects nobody by itself. */
const triggers = new Set(DEFENSES.flatMap((defense) => defense.triggers ?? []));
/** The spells of each group, by their ID. */
const found = new Map(GROUPS.map((group) => [group, new Map()]));
let tries = 0;
for await (const fight of findFights(folder)) {
  tries += 1;
  // The auras from before the pull have no event.
  fight.auras.forEach(({ spell, source, target }) => {
    addAura(spell, 'at the pull', source, target);
  });
  fight.events.forEach(addEvent);
}
if (tries === 0) {
  console.error(`There is no try against a boss in the logs of ${folder}`);
  process.exitCode = 1;
} else {
  printList();
}

function addEvent(event) {
  const { kind, type, spell, source, target } = event;
  if (kind === 'aura') {
    addAura(spell, type, source, target);
  } else if (kind === 'absorb' && isPlayer(target.guid)) {
    add(SHIELDS, event.shield, type, DEFENSE_INDEX.auras);
  } else if (kind === 'heal' && isPlayer(target.guid)) {
    add(HEALS, spell, type, DEFENSE_INDEX.heals);
  } else if (kind === 'cast' && source && isPlayer(source.guid)) {
    add(CASTS, spell, type, DEFENSE_INDEX.casts);
  }
}

function addAura(spell, type, source, target) {
  if (isPlayer(target.guid)) {
    const isFromFriend = !source || isFriendly(source);
    add(isFromFriend ? FRIENDLY_AURAS : HOSTILE_AURAS, spell, type, DEFENSE_INDEX.auras);
  } else if (source && isPlayer(source.guid) && !isFriendly(target)) {
    add(DEBUFFS, spell, type, DEFENSE_INDEX.auras);
  }
}

/** Counts an event about a spell, unless the catalog has the spell. */
function add(group, { id, name }, type, known) {
  if (!known.has(id) && !triggers.has(id)) {
    const spells = found.get(group);
    const { counts } = spells.get(id) ?? { counts: new Map() };
    counts.set(type, (counts.get(type) ?? 0) + 1);
    // An update of the game can change a name, and another language has its own.
    spells.set(id, { name, counts });
  }
}

function printList() {
  const others = new Set(
    GROUPS.filter((group) => group !== CASTS).flatMap((group) => [...found.get(group).keys()]),
  );
  for (const group of GROUPS) {
    const spells = [...found.get(group)]
      .filter(([id]) => group !== CASTS || !(others.has(id) || isKnown(id)))
      .filter(([id, { name }]) => isWanted(id, name))
      .map(([id, { name, counts }]) => ({ id, name, counts, sum: addUp(counts) }))
      .sort((one, other) => other.sum - one.sum || one.id - other.id);
    console.log(`${group}: ${spells.length}`);
    spells.forEach(({ id, name, counts }) => {
      console.log(`${id.toString().padStart(9)}  ${name}: ${describeCounts(counts)}`);
    });
  }
  console.log(
    `From ${tries} tries. \`docs/defenses-research.md\` tells how to add one to the catalog.`,
  );
}

/** Whether the catalog has the spell as something else than a cast. */
function isKnown(id) {
  return DEFENSE_INDEX.auras.has(id) || DEFENSE_INDEX.heals.has(id);
}

function isWanted(id, name) {
  return id.toString() === text || name.toLowerCase().includes(text.toLowerCase());
}

function addUp(counts) {
  return [...counts.values()].reduce((sum, count) => sum + count, 0);
}

function describeCounts(counts) {
  return [...counts].map(([type, count]) => `${count} ${type}`).join(', ');
}
