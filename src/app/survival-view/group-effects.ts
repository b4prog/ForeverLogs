import type { Spell, Unit } from '../combat-log/log-event';
import type { Defense } from '../defenses/defense';
import { isCounted } from '../survival-analysis/find-covers';
import type { Influence, InfluenceGroup } from '../survival-analysis/find-influences';
import type { Use } from '../survival-analysis/find-uses';
import type { PlayerSurvival } from '../survival-analysis/survival-record';

/** The groups of effects that the timeline shows, in this order. */
export const EFFECT_GROUPS = [
  { id: 'personal', name: 'Personal' },
  { id: 'external', name: 'From other players' },
  { id: 'raid', name: 'For the raid' },
  { id: 'item', name: 'Items' },
  { id: 'consumable', name: 'Consumables' },
  { id: 'attacker', name: 'On attackers' },
  { id: 'risk', name: 'Risks' },
] as const satisfies readonly { id: InfluenceGroup; name: string }[];

type Named = Pick<EffectRow, 'group' | 'spell' | 'defense'>;

/** All the times of one effect, which the timeline shows as a row. */
export interface EffectRow {
  /** Tells the rows apart. */
  id: string;
  group: InfluenceGroup;
  /** As the log has it. */
  spell: Spell;
  defense: Defense;
  /** The enemy that has it. Missing for what the player has. */
  enemy?: Unit;
  influences: readonly Influence[];
  uses: readonly Use[];
  /** Whether it counts as protection against a hit: see `isCounted`. */
  isCounted: boolean;
}

/**
 * Puts the effects with the same name together, in the order in which they first appear. Those of different ranks have
 * different IDs, but are the same for a visitor. What the catalog does not have is not among them.
 */
export function groupEffects({ influences, uses }: PlayerSurvival): EffectRow[] {
  const rows = new Map<string, EffectRow & { influences: Influence[]; uses: Use[] }>();
  const open = ({ group, spell, defense }: Use | Named, enemy?: Unit) => {
    const id = [group, spell.name, enemy?.guid].filter((part) => part).join('/');
    const row = rows.get(id) ?? {
      ...{ id, group, spell, defense, enemy, influences: [], uses: [] },
      isCounted: false,
    };
    rows.set(id, row);
    return row;
  };
  for (const influence of influences) {
    const { group, span, defense } = influence;
    if (defense) {
      const enemy = span.isOnEnemy ? span.target : undefined;
      const row = open({ group, spell: span.spell, defense }, enemy);
      row.influences.push(influence);
      row.isCounted ||= isCounted(influence);
    }
  }
  for (const use of uses) {
    const row = open(use);
    row.uses.push(use);
    row.isCounted ||= isCounted(use);
  }
  return [...rows.values()];
}
