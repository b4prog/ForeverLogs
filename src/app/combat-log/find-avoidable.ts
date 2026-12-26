import { AVOIDABLE_ATTACKS, type AvoidableAttacks } from './avoidable-attacks';
import type { Hit } from './hit';
import { creatureId } from './unit';

/** In milliseconds. How much later than the first player an attack can hit the last one. */
const MAX_SPREAD = 500;

/** A frontal attack, with everybody whom it hit. */
interface FrontalAttack {
  time: number;
  source: string;
  spellId: number;
  hits: Hit[];
}

/** Whether the site knows an attack of this encounter that players can avoid. */
export function hasAvoidable(encounterId: number): boolean {
  return AVOIDABLE_ATTACKS.has(encounterId);
}

/**
 * Finds the hits that the players could have avoided, among all the damage that they took in a fight.
 *
 * A frontal attack always hits the player whom the enemy attacks, which is not a mistake. The log does not
 * tell who that is. It is the one among those hit whom the enemy hit in melee last.
 */
export function findAvoidable(encounterId: number, hits: readonly Hit[]): ReadonlySet<Hit> {
  const attacks = AVOIDABLE_ATTACKS.get(encounterId);
  if (!attacks) {
    return new Set();
  }
  const others = findFrontalAttacks(attacks, hits).flatMap((attack) => {
    const tanked = findTanked(attack, hits);
    return attack.hits.filter(({ player }) => player !== tanked?.player);
  });
  return new Set([...hits.filter((hit) => isForNobody(hit, attacks)), ...others]);
}

function isForNobody(hit: Hit, { spells = [], creatures = [] }: AvoidableAttacks): boolean {
  const { spell, source } = hit;
  return spell
    ? spells.includes(spell.id)
    : isMelee(hit) && creatures.includes(creatureId(source?.guid ?? ''));
}

function findFrontalAttacks(
  { frontalSpells = [] }: AvoidableAttacks,
  hits: readonly Hit[],
): FrontalAttack[] {
  const attacks: FrontalAttack[] = [];
  for (const hit of hits) {
    const spellId = hit.spell?.id;
    if (spellId === undefined || !frontalSpells.includes(spellId)) {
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

/** If the enemy hit none of them in melee before, this is the first one whom the attack hit. */
function findTanked({ time, source, hits }: FrontalAttack, all: readonly Hit[]): Hit | undefined {
  const players = new Set(hits.map(({ player }) => player));
  const melee = all.filter(
    (hit) =>
      hit.time <= time && isMelee(hit) && hit.source?.guid === source && players.has(hit.player),
  );
  return melee.at(-1) ?? hits[0];
}

function isMelee({ spell, environment }: Hit): boolean {
  return !spell && !environment;
}
