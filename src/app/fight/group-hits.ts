import type { Player, PlayerClass } from '../combat-log/fight';
import type { Hit } from '../combat-log/find-damage';
import { creatureId } from '../combat-log/unit';
import { assertNever } from '../shared/assert-never';
import { namePlayer } from './name-player';

/** What the hits of a group have in common. */
export type Grouping = 'player' | 'ability' | 'target';

interface GroupName {
  /** The GUID of the player or the ID of the creature. Empty if the log does not tell the player. */
  id: string;
  name: string;
  playerClass?: PlayerClass;
  /** The name of the pet that uses the ability. */
  pet?: string;
}

/** The hits of a player, with an ability or on a kind of target. */
export interface HitGroup extends GroupName {
  hits: number;
  criticalHits: number;
  amount: number;
}

export function groupHits(
  hits: readonly Hit[],
  grouping: Grouping,
  players: ReadonlyMap<string, Player>,
): HitGroup[] {
  const groups = new Map<string, HitGroup>();
  for (const hit of hits) {
    const name = nameGroup(hit, grouping, players);
    const group = groups.get(name.id) ?? { ...name, hits: 0, criticalHits: 0, amount: 0 };
    group.hits += 1;
    group.criticalHits += hit.critical ? 1 : 0;
    group.amount += hit.amount;
    groups.set(group.id, group);
  }
  return [...groups.values()];
}

/** Puts groups together, such as all the players of the raid. */
export function addGroups(name: string, groups: readonly HitGroup[]): HitGroup {
  const total: HitGroup = { id: '', name, hits: 0, criticalHits: 0, amount: 0 };
  for (const { hits, criticalHits, amount } of groups) {
    total.hits += hits;
    total.criticalHits += criticalHits;
    total.amount += amount;
  }
  return total;
}

function nameGroup(hit: Hit, grouping: Grouping, players: ReadonlyMap<string, Player>): GroupName {
  switch (grouping) {
    case 'player':
      return nameOwner(hit, players);
    case 'ability':
      return nameAbility(hit);
    case 'target':
      return { id: creatureId(hit.target.guid), name: hit.target.name };
    default:
      return assertNever(grouping);
  }
}

function nameOwner({ player: id = '' }: Hit, players: ReadonlyMap<string, Player>): GroupName {
  const player = players.get(id);
  return { id, name: namePlayer(player), playerClass: player?.playerClass };
}

/**
 * The name tells the abilities apart, not the ID of the spell. Some have several IDs, such as Whirlwind
 * with one for each hand, and a table would show the same name twice.
 */
function nameAbility({ pet, spell }: Hit): GroupName {
  const name = spell?.name ?? 'Melee';
  return { id: `${name}/${pet?.name ?? ''}`, name, pet: pet?.name };
}
