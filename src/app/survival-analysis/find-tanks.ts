import type { FightRecord } from '../player-analysis/fight-record';
import { findSpec } from '../player-analysis/find-spec';

/** A player who got this part of all blows of the enemies was a tank, whatever the talents are. */
const MIN_SHARE = 0.2;

/** With less of them, chance decides who got the most. */
const MIN_BLOWS = 10;

/**
 * Finds the tanks of a fight, by GUID. The one who got the most blows is the first. Talents alone would miss a player
 * who tanks with others, or whose talents the log does not have.
 */
export function findTanks(raid: FightRecord): string[] {
  const players = raid.fight.players.map(({ guid }) => ({
    guid,
    blows: raid.attacks.get(guid)?.length ?? 0,
  }));
  const all = players.reduce((sum, { blows }) => sum + blows, 0);
  const enough = Math.max(MIN_BLOWS, MIN_SHARE * all);
  return players
    .filter(({ guid, blows }) => blows >= enough || findSpec(raid, guid)?.role === 'tank')
    .sort((one, other) => other.blows - one.blows)
    .map(({ guid }) => guid);
}
