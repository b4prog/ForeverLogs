import type { Player, PlayerClass } from '../combat-log/fight';
import type { Hit } from '../combat-log/hit';
import type { Unit } from '../combat-log/log-event';
import { creatureId, isPet, isPlayer } from '../combat-log/unit';
import { assertNever } from '../shared/assert-never';
import { NO_SPELL } from '../spell-icon/no-spell';
import { namePlayer } from './name-player';

/** What the hits of a group have in common. */
export type Grouping = 'player' | 'ability' | 'target' | 'source';

/** By GUID. */
export type Players = ReadonlyMap<string, Player>;

/** What gives a group its name. Auras have it too. */
type Named = Pick<Hit, 'player' | 'pet' | 'target' | 'source' | 'spell' | 'environment'>;

export interface GroupName {
  /** Tells the groups apart. Empty if the log does not tell the player. */
  id: string;
  name: string;
  /** What else tells the group apart, such as the class of a player or the pet that uses an ability. */
  detail?: string;
  playerClass?: PlayerClass;
  /** Only for an ability: the spell that gives the icon, or `NO_SPELL`. */
  spellId?: number;
}

/** What hits add up to. `Hit` explains the amounts. */
interface Sums {
  hits: number;
  criticalHits: number;
  amount: number;
  absorbed: number;
  blocked: number;
  resisted: number;
  overhealing: number;
}

const NOTHING: Sums = {
  hits: 0,
  criticalHits: 0,
  amount: 0,
  absorbed: 0,
  blocked: 0,
  resisted: 0,
  overhealing: 0,
};

/** The hits of a player, with an ability, on a kind of target or from a kind of source. */
export interface HitGroup extends GroupName, Sums {}

export function groupHits(hits: readonly Hit[], grouping: Grouping, players: Players): HitGroup[] {
  const groups = new Map<string, HitGroup>();
  for (const hit of hits) {
    const name = nameGroup(hit, grouping, players);
    groups.set(name.id, add(groups.get(name.id) ?? { ...name, ...NOTHING }, count(hit)));
  }
  return [...groups.values()];
}

/** Puts the things together whose names have the same ID. */
export function collect<Thing>(
  things: readonly Thing[],
  nameOf: (thing: Thing) => GroupName,
): { name: GroupName; things: Thing[] }[] {
  const groups = new Map<string, { name: GroupName; things: Thing[] }>();
  for (const thing of things) {
    const name = nameOf(thing);
    const group = groups.get(name.id) ?? { name, things: [] };
    group.things.push(thing);
    groups.set(name.id, group);
  }
  return [...groups.values()];
}

/** Puts groups together, such as all the players of the raid. */
export function addGroups(name: string, groups: readonly HitGroup[]): HitGroup {
  return groups.reduce(add, { id: '', name, ...NOTHING });
}

/** Tells which group has the hit. */
export function nameGroup(hit: Named, grouping: Grouping, players: Players): GroupName {
  switch (grouping) {
    case 'player':
      return nameMember(hit.player, players);
    case 'ability':
      return nameAbility(hit);
    case 'target':
      return nameUnit(hit.target, players);
    case 'source':
      return hit.environment
        ? { id: 'environment', name: 'Environment' }
        : nameUnit(hit.source, players);
    default:
      return assertNever(grouping);
  }
}

/** The hit can name a player whom the fight does not, such as someone outside of the raid. */
function nameMember(id = '', players: Players, nameInHit?: string): GroupName {
  const player = players.get(id);
  const playerClass = player?.playerClass;
  const name = namePlayer(player?.name ?? nameInHit);
  return { id, name, detail: playerClass, playerClass };
}

/**
 * The name tells the abilities apart, not the ID of the spell. Some have several IDs, such as Whirlwind
 * with one for each hand, and a table would show the same name twice.
 */
function nameAbility({ pet, spell, environment }: Named): GroupName {
  const name = environment ?? spell?.name ?? 'Melee';
  const ability = { name, spellId: spell?.id ?? NO_SPELL };
  return pet
    ? { ...ability, id: `${name}/${pet.name}`, detail: pet.name }
    : { ...ability, id: name };
}

/** All creatures of a kind are the same here, but each player and each pet has a name of its own. */
export function nameUnit(unit: Unit | undefined, players: Players): GroupName {
  if (!unit) {
    return { id: 'unknown', name: 'Unknown' };
  }
  const { guid, name } = unit;
  if (isPlayer(guid)) {
    return nameMember(guid, players, name);
  }
  return isPet(guid) ? { id: name, name, detail: 'Pet' } : { id: creatureId(guid), name };
}

/** The name of a group in a filter, which has no room for more than a line of text. */
export function nameOption({ name, detail, playerClass }: GroupName): string {
  return detail && !playerClass ? `${name} (${detail})` : name;
}

function count(hit: Hit): Sums {
  return {
    hits: hit.isLeftover ? 0 : 1,
    criticalHits: hit.critical ? 1 : 0,
    amount: hit.amount,
    absorbed: hit.absorbed,
    blocked: hit.blocked ?? 0,
    resisted: hit.resisted ?? 0,
    overhealing: hit.overhealing ?? 0,
  };
}

/** Adds to a group, and gives that same group. */
function add(group: HitGroup, sums: Sums): HitGroup {
  group.hits += sums.hits;
  group.criticalHits += sums.criticalHits;
  group.amount += sums.amount;
  group.absorbed += sums.absorbed;
  group.blocked += sums.blocked;
  group.resisted += sums.resisted;
  group.overhealing += sums.overhealing;
  return group;
}
