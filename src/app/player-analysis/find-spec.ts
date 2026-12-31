import type { FightRecord } from './fight-record';
import { KNOWN_SPECS } from './known-specs';
import { measurePeriods, overlapPeriods } from './period';
import { findFighting } from './player-record';
import type { Spec } from './spec';
import { countPoints, type TreePoints } from './talent-trees';

/** Tells how a player divided the talent points. Empty if the log does not have the talents of the player. */
export function findPoints(raid: FightRecord, guid: string): TreePoints[] {
  const playerClass = raid.fight.players.find((player) => player.guid === guid)?.playerClass;
  const talents = raid.infos.get(guid)?.talents ?? [];
  return playerClass && talents.length > 0 ? countPoints(playerClass, talents) : [];
}

/**
 * Finds the specialization of a player: the tree with the most talent points. If a tree has several roles, the player
 * has the one in whose form they fought longer. Without any fight, the form that lasted longer decides.
 */
export function findSpec(raid: FightRecord, guid: string): Spec | undefined {
  const playerClass = raid.fight.players.find((player) => player.guid === guid)?.playerClass;
  const trees = findPoints(raid, guid);
  const most = Math.max(...trees.map(({ points }) => points));
  const tree = trees.find(({ points }) => points === most)?.tree;
  return KNOWN_SPECS.filter((spec) => spec.playerClass === playerClass && spec.tree === tree)
    .map((spec) => ({ spec, ...measureForm(raid, guid, spec) }))
    .sort((one, other) => other.fighting - one.fighting || other.all - one.all)[0]?.spec;
}

/** Tells how long a player had the form of a specialization, and how long they fought in it, in milliseconds. */
function measureForm(
  raid: FightRecord,
  guid: string,
  spec: Spec,
): { all: number; fighting: number } {
  const inForm = raid.findBuff(guid, spec.form);
  const fighting = overlapPeriods(inForm, findFighting(raid, guid, spec));
  return { all: measurePeriods(inForm), fighting: measurePeriods(fighting) };
}
