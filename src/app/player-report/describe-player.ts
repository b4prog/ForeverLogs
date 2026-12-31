import type { Fight, Player } from '../combat-log/fight';
import type { Hit } from '../combat-log/hit';
import type { CombatantInfoEvent } from '../combat-log/log-event';
import { formatDecimal, formatWhole } from '../fight/format-number';
import { sortNamed } from '../fight/name-player';
import { measureFight } from '../fight/time-range';
import type { FightRecord } from '../player-analysis/fight-record';
import { findPoints, findSpec } from '../player-analysis/find-spec';
import type { Role, Spec } from '../player-analysis/spec';

/** Something about a player, such as `Damage per second` with `1,234`. */
export interface Fact {
  label: string;
  value: string;
}

/** The players who have the same role in the raid. */
export interface RoleGroup {
  /** Tells the groups apart. */
  id: Role | 'unknown';
  /** The name of the group, such as `Tanks`. */
  name: string;
  players: Player[];
}

const ROLES: readonly Pick<RoleGroup, 'id' | 'name'>[] = [
  { id: 'tank', name: 'Tanks' },
  { id: 'healer', name: 'Healers' },
  { id: 'damage', name: 'Damage' },
  // The log does not have their talents.
  { id: 'unknown', name: 'Others' },
];

const ROLE_NAMES: Readonly<Record<Role, string>> = {
  tank: 'Tank',
  healer: 'Healer',
  damage: 'Damage dealer',
};

const LIST = new Intl.ListFormat('en-GB', { type: 'unit' });

/** A shirt and a tabard have no item level. As in `CombatantInfoEvent`. */
const [SHIRT, TABARD] = [3, 18];

/** Puts the players with a name into groups by role, and leaves out the groups without any player. */
export function groupByRole(raid: FightRecord): RoleGroup[] {
  const players = sortNamed(raid.fight.players).map((player) => ({
    player,
    role: findSpec(raid, player.guid)?.role ?? 'unknown',
  }));
  return ROLES.map((group) => ({
    ...group,
    players: players.flatMap(({ player, role }) => (role === group.id ? player : [])),
  })).filter((group) => group.players.length > 0);
}

/** Such as `Feral Druid, Tank`. For a player without talents in the log, this is only the class. */
export function describeSpec(spec?: Spec, player?: Player): string {
  return spec
    ? `${spec.tree} ${spec.playerClass}, ${ROLE_NAMES[spec.role]}`
    : (player?.playerClass ?? 'Unknown class');
}

/** Tells how much a player did, and with which equipment and talents. Leaves out what the log does not tell. */
export function listFacts(raid: FightRecord, guid: string, spec?: Spec): Fact[] {
  const isHealer = spec?.role === 'healer';
  const amount = addUp(isHealer ? raid.healing : raid.damage, guid);
  const itemLevel = findItemLevel(raid.infos.get(guid));
  const talents = findPoints(raid, guid)
    .filter(({ points }) => points > 0)
    .map(({ tree, points }) => `${formatWhole(points)} ${tree}`);
  return [
    {
      label: isHealer ? 'Healing per second' : 'Damage per second',
      value: formatWhole(amount / countSeconds(raid.fight)),
    },
    ...(itemLevel === undefined
      ? []
      : [{ label: 'Average item level', value: formatDecimal(itemLevel) }]),
    ...(talents.length > 0 ? [{ label: 'Talent points', value: LIST.format(talents) }] : []),
  ];
}

function countSeconds(fight: Fight): number {
  return measureFight(fight) / 1000;
}

function addUp(hits: readonly Hit[], guid: string): number {
  return hits.reduce((sum, { player, amount }) => sum + (player === guid ? amount : 0), 0);
}

function findItemLevel(info?: CombatantInfoEvent): number | undefined {
  const levels = (info?.gear ?? []).flatMap((item, slot) =>
    item && slot !== SHIRT && slot !== TABARD ? item.itemLevel : [],
  );
  return levels.length > 0
    ? levels.reduce((sum, level) => sum + level, 0) / levels.length
    : undefined;
}
