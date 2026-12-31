import type { FightRecord } from './fight-record';
import { KNOWN_SPECS } from './known-specs';
import { measurePeriods } from './period';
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
 * has the one whose form lasted longer.
 */
export function findSpec(raid: FightRecord, guid: string): Spec | undefined {
  const playerClass = raid.fight.players.find((player) => player.guid === guid)?.playerClass;
  const trees = findPoints(raid, guid);
  const most = Math.max(...trees.map(({ points }) => points));
  const tree = trees.find(({ points }) => points === most)?.tree;
  return KNOWN_SPECS.filter((spec) => spec.playerClass === playerClass && spec.tree === tree)
    .map((spec) => ({ spec, time: measurePeriods(raid.findBuff(guid, spec.form)) }))
    .sort((one, other) => other.time - one.time)[0]?.spec;
}
