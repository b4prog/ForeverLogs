import type { Fight } from '../combat-log/fight';
import { findDamageDone, findDamageTaken } from '../combat-log/find-damage';
import { findHealing, findHealingTaken } from '../combat-log/find-healing';
import type { Hit } from '../combat-log/hit';
import { hasAvoidable } from '../mechanics/find-avoidable';
import { findAvoidableDamage } from '../mechanics/find-player-hits';
import { KNOWN_BOSSES } from '../mechanics/known-bosses';
import { formatPercentage, formatWhole } from './format-number';
import type { HitGroup } from './group-hits';
import type { MeterColumn } from './meter-table';

type Column = MeterColumn<HitGroup>;

/** A question about a fight that adding up hits answers, such as who took how much damage. */
export interface Analysis {
  /** What the address of the page has. */
  id: string;
  name: string;
  /** What the hits add up to. */
  amount: 'Damage' | 'Healing';
  find: (fight: Fight) => Hit[];
  /** Several abilities that the visitor can choose together. */
  abilitySet?: AbilitySet;
  /** What the visitor can group the hits by, and choose one of. */
  groupings: readonly ['player', 'ability', 'target' | 'source'];
  /** What a second table groups the hits of a single player by. Missing if there is none. */
  details?: 'target' | 'source';
  /** What the table has after the amount, its share and how much it is per second. */
  columns: readonly Column[];
  /** Explains the amount if the columns alone could mislead. */
  note?: string;
  /** Together with the preposition, for `The raid did no damage to Frost Warden`. */
  verb: 'did' | 'took' | 'received';
  preposition: 'to' | 'from' | 'on';
}

/** Some of the abilities, such as those that players can avoid. */
export interface AbilitySet {
  /** What the address of the page has. */
  id: string;
  name: string;
  /** Whether the site knows any of these abilities in a fight, whether they hit somebody or not. */
  isKnown: (fight: Fight) => boolean;
  /** Finds those hits of the fight that belong to it. */
  find: (fight: Fight, hits: readonly Hit[]) => ReadonlySet<Hit>;
  /** Explains what belongs to it. */
  note: string;
}

const AVOIDABLE: AbilitySet = {
  id: 'avoidable',
  name: 'Avoidable damage',
  isKnown: ({ encounterId }) => hasAvoidable(KNOWN_BOSSES.get(encounterId)),
  find: (fight, hits) => findAvoidableDamage(fight, KNOWN_BOSSES.get(fight.encounterId), hits),
  note: 'Avoidable damage is what players do not take if they stand and move well. A frontal attack does not count for the player whom the enemy was attacking. Damage that depends on others, such as on their distance, a dispel or an interrupt, does not count either.',
};

const ABSORBED: Column = {
  label: 'Absorbed',
  value: ({ absorbed }) => absorbed,
  format: formatWhole,
};

const CRITICAL: Column = {
  label: 'Critical',
  value: ({ criticalHits, hits }) => divide(criticalHits, hits),
  format: formatPercentage,
};

/** What the tables of healing have. */
const HEALING_COLUMNS: readonly Column[] = [
  {
    label: 'Overhealing',
    value: ({ amount, overhealing }) => divide(overhealing, amount + overhealing),
    format: formatPercentage,
  },
  ABSORBED,
  ...countHits('Heals', 'Average heal'),
  CRITICAL,
];

const HEALING_NOTE = 'The healing includes what shields absorbed, but not the overhealing.';

export const DAMAGE_DONE: Analysis = {
  id: 'damage-done',
  name: 'Damage done',
  amount: 'Damage',
  find: findDamageDone,
  groupings: ['player', 'ability', 'target'],
  columns: [...countHits('Hits', 'Average hit'), CRITICAL],
  verb: 'did',
  preposition: 'to',
};

export const DAMAGE_TAKEN: Analysis = {
  id: 'damage-taken',
  name: 'Damage taken',
  amount: 'Damage',
  find: findDamageTaken,
  abilitySet: AVOIDABLE,
  groupings: ['player', 'ability', 'source'],
  columns: [
    ...countHits('Hits', 'Average hit'),
    ABSORBED,
    { label: 'Blocked', value: ({ blocked }) => blocked, format: formatWhole },
    { label: 'Resisted', value: ({ resisted }) => resisted, format: formatWhole },
  ],
  note: 'The damage includes what shields absorbed, but not what was blocked or resisted.',
  verb: 'took',
  preposition: 'from',
};

export const HEALING: Analysis = {
  id: 'healing',
  name: 'Healing',
  amount: 'Healing',
  find: findHealing,
  groupings: ['player', 'ability', 'target'],
  details: 'target',
  columns: HEALING_COLUMNS,
  note: HEALING_NOTE,
  verb: 'did',
  preposition: 'on',
};

export const HEALING_TAKEN: Analysis = {
  id: 'healing-taken',
  name: 'Healing taken',
  amount: 'Healing',
  find: findHealingTaken,
  groupings: ['player', 'ability', 'source'],
  details: 'source',
  columns: HEALING_COLUMNS,
  note: HEALING_NOTE,
  verb: 'received',
  preposition: 'from',
};

/** In the order in which the page of a try links to them. */
export const ANALYSES: readonly Analysis[] = [DAMAGE_DONE, DAMAGE_TAKEN, HEALING, HEALING_TAKEN];

function countHits(hitsLabel: string, averageLabel: string): Column[] {
  return [
    { label: hitsLabel, value: ({ hits }) => hits, format: formatWhole },
    { label: averageLabel, value: ({ amount, hits }) => divide(amount, hits), format: formatWhole },
  ];
}

/** There can be no hits at all, such as for a shield that ended before it absorbed anything. */
function divide(part: number, whole: number): number {
  return whole > 0 ? part / whole : 0;
}
