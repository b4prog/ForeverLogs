import type { Hit } from '../combat-log/hit';
import { creatureId } from '../combat-log/unit';
import type { KnownBoss } from './mechanic';

/** In milliseconds. How much later than the first player an attack can hit the last one. */
const MAX_SPREAD = 500;

/** What tells whether a player could avoid a hit. A melee hit has neither a spell nor an environment. */
export type TakenHit = Pick<Hit, 'time' | 'player' | 'source' | 'spell' | 'environment'>;

/** A frontal attack, with everybody whom it hit. */
interface FrontalAttack {
  time: number;
  source: string;
  spellId: number;
  hits: TakenHit[];
}

/** Whether the site knows an attack of this boss that players can avoid. */
export function hasAvoidable(boss: KnownBoss | undefined): boolean {
  if (!boss) {
    return false;
  }
  const { mechanics, avoidableCreatures = [] } = boss;
  return avoidableCreatures.length > 0 || mechanics.some(({ avoidableBy }) => avoidableBy);
}

/**
 * Finds the hits that the players could have avoided, among all those that they took in a fight. There are none
 * if the site does not know the boss.
 *
 * A frontal attack always hits the player whom the enemy attacks, which is not a mistake. The log does not
 * tell who that is. It is the one among those hit whom the enemy attacked in melee last. So the hits have to
 * include the attacks that missed.
 */
export function findAvoidable(
  boss: KnownBoss | undefined,
  hits: readonly TakenHit[],
): ReadonlySet<TakenHit> {
  if (!boss) {
    return new Set();
  }
  const others = findFrontalAttacks(boss, hits).flatMap((attack) => {
    const tanked = findTanked(attack, hits);
    return attack.hits.filter(({ player }) => player !== tanked?.player);
  });
  return new Set([...findForNobody(boss, hits), ...others]);
}

/** Finds the hits that nobody has to take. */
function findForNobody(boss: KnownBoss, hits: readonly TakenHit[]): TakenHit[] {
  const spells = findSpells(boss, 'all');
  const { avoidableCreatures = [] } = boss;
  return hits.filter((hit) =>
    hit.spell
      ? spells.has(hit.spell.id)
      : isMelee(hit) && avoidableCreatures.includes(creatureId(hit.source?.guid ?? '')),
  );
}

/** Finds the spells whose hits these players can avoid. */
function findSpells({ mechanics }: KnownBoss, players: 'all' | 'others'): ReadonlySet<number> {
  const avoidable = mechanics.filter(({ avoidableBy }) => avoidableBy === players);
  return new Set(avoidable.flatMap(({ hits = [] }) => hits));
}

function findFrontalAttacks(boss: KnownBoss, hits: readonly TakenHit[]): FrontalAttack[] {
  const spells = findSpells(boss, 'others');
  const attacks: FrontalAttack[] = [];
  for (const hit of hits) {
    const spellId = hit.spell?.id;
    if (spellId === undefined || !spells.has(spellId)) {
      continue;
    }
    const { time, source: { guid: source } = { guid: '' } } = hit;
    const same = attacks
      .filter((attack) => attack.source === source && attack.spellId === spellId)
      .at(-1);
    if (same && time - same.time <= MAX_SPREAD) {
      same.hits.push(hit);
    } else {
      attacks.push({ time, source, spellId, hits: [hit] });
    }
  }
  return attacks;
}

/**
 * If the enemy attacked none of them in melee before, as right after the death of a tank, this is the one whom it
 * attacks next, or else the first one whom the attack hit.
 */
function findTanked(
  { time, source, hits }: FrontalAttack,
  all: readonly TakenHit[],
): TakenHit | undefined {
  const players = new Set(hits.map(({ player }) => player));
  const melee = all.filter(
    (hit) => isMelee(hit) && hit.source?.guid === source && players.has(hit.player),
  );
  return melee.filter((hit) => hit.time <= time).at(-1) ?? melee[0] ?? hits[0];
}

export function isMelee({ spell, environment }: TakenHit): boolean {
  return !spell && !environment;
}
