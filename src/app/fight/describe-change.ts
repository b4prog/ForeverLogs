import type { Player } from '../combat-log/fight';
import type { HealthChange } from '../combat-log/find-deaths';
import type { Hit } from '../combat-log/hit';
import { NO_SPELL } from '../spell-icon/no-spell';
import { formatPercentage, formatWhole } from './format-number';
import { nameGroup } from './group-hits';

type Players = ReadonlyMap<string, Player>;

/** What changed the health of a player, such as `Frostbolt`. */
export function nameChange(change: HealthChange, players: Players): string {
  return change.kind === 'unknown' ? 'Unknown' : nameGroup(change, 'ability', players).name;
}

/** The spell that gives a change its icon. It is `NO_SPELL` for a melee hit, a fall or an unknown loss. */
export function spellOf({ spell }: HealthChange): number {
  return spell?.id ?? NO_SPELL;
}

/** Who changed the health of a player. Missing if the log does not tell. */
export function nameSource(change: HealthChange, players: Players): string | undefined {
  return change.source && nameGroup(change, 'source', players).name;
}

/** What killed a player, such as `Frostbolt from Frost Warden`. */
export function nameCause(killingBlow: HealthChange, players: Players): string {
  if (killingBlow.kind === 'unknown') {
    return 'Unknown cause';
  }
  const source = nameSource(killingBlow, players);
  return nameChange(killingBlow, players) + (source ? ` from ${source}` : '');
}

/**
 * How hard a killing blow was for the player, such as `1,200 damage at 42.0% health`. Empty if the log
 * does not tell the health.
 */
export function describeBlow({ kind, amount, health }: HealthChange): string {
  if (!health) {
    return '';
  }
  const { before, max } = health;
  const blow = kind === 'instakill' ? 'Killed instantly' : `${formatWhole(amount)} damage`;
  return `${blow} at ${before === max ? 'full' : formatPercentage(before / max)} health`;
}

type Details = Pick<
  Hit,
  'critical' | 'absorbed' | 'blocked' | 'resisted' | 'overkill' | 'overhealing'
>;

/** What tells more about a hit or a heal, such as `critical` and `300 absorbed`. */
export function listDetails(change: Partial<Details>): string[] {
  const { critical, absorbed, blocked, resisted, overkill, overhealing } = change;
  const amounts = { absorbed, blocked, resisted, overkill, overhealing };
  return [
    ...(critical ? ['critical'] : []),
    ...Object.entries(amounts)
      .filter(([, amount]) => amount)
      .map(([name, amount = 0]) => `${formatWhole(amount)} ${name}`),
  ];
}
