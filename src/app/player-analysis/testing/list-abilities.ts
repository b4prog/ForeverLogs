import { findAbility } from '../analyze-player';
import type { Ability, Check, Condition } from '../check';

/** Finds every ability that a check needs, also those of its conditions. */
export function listAbilities(check: Check): Ability[] {
  const conditions: readonly Condition[] = 'when' in check ? check.when : [];
  return [
    findAbility(check),
    'usedBy' in check ? check.usedBy : undefined,
    'change' in check ? check.change?.auras : undefined,
    ...conditions.map((condition) => ('aura' in condition ? condition.aura : undefined)),
  ].flatMap((ability) => ability ?? []);
}
