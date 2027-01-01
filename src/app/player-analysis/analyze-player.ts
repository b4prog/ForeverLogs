import { checkProc, checkRenewals, checkUptime } from './check-auras';
import {
  checkAttacking,
  checkCasting,
  checkPet,
  checkStoppedCasts,
  checkTiming,
  checkUses,
} from './check-casts';
import type { Ability, Check, CheckKind, Goal } from './check';
import { checkLoss } from './check-loss';
import {
  checkElixirs,
  checkEnchants,
  checkFlask,
  checkFood,
  checkPotions,
} from './check-preparation';
import { checkComboPoints, checkMana, checkOverhealing } from './check-resources';
import { checkAvoidable, checkDead } from './check-survival';
import { COMMON_CHECKS } from './common-checks';
import type { FightRecord } from './fight-record';
import { type Finding, rate, type Rating, type Result } from './finding';
import { findSpell, limitToMelee, type PlayerRecord, recordPlayer } from './player-record';
import type { Spec } from './spec';

/** What makes the results of a kind of check, and what a good one is. */
interface Method<Kind extends CheckKind> {
  /** Gives nothing if the log does not tell enough. */
  find: (record: PlayerRecord, check: Check<Kind>) => Result | undefined;
  /** What counts if the check has no goal of its own. */
  goal: Goal;
}

const METHODS: { readonly [Kind in CheckKind]: Method<Kind> } = {
  uptime: { find: checkUptime, goal: { good: 0.9, fair: 0.75 } },
  use: { find: checkUses, goal: { good: 0.8, fair: 0.6 } },
  proc: { find: checkProc, goal: { good: 0.9, fair: 0.75 } },
  timing: { find: checkTiming, goal: { good: 0.9, fair: 0.75 } },
  renewal: { find: checkRenewals, goal: { good: 0.1, fair: 0.25 } },
  loss: { find: checkLoss, goal: { good: 0.05, fair: 0.1 } },
  comboPoints: { find: checkComboPoints, goal: { good: 0.05, fair: 0.1 } },
  casting: { find: checkCasting, goal: { good: 0.8, fair: 0.65 } },
  stoppedCasts: { find: checkStoppedCasts, goal: { good: 0.1, fair: 0.2 } },
  attacking: { find: checkAttacking, goal: { good: 0.9, fair: 0.8 } },
  pet: { find: checkPet, goal: { good: 0.9, fair: 0.75 } },
  overhealing: { find: checkOverhealing, goal: { good: 0.3, fair: 0.5 } },
  mana: { find: checkMana, goal: { good: 0.3, fair: 0.5 } },
  dead: { find: checkDead, goal: { good: 0, fair: 0.1 } },
  // The value is the part of what the average player gets.
  avoidable: { find: checkAvoidable, goal: { good: 0.75, fair: 1.5 } },
  food: { find: checkFood, goal: { good: 1, fair: 1 } },
  flask: { find: checkFlask, goal: { good: 1, fair: 0 } },
  // Any number of them is fine.
  elixirs: { find: checkElixirs, goal: { good: 0, fair: 0 } },
  potions: { find: checkPotions, goal: { good: 1, fair: 0 } },
  enchants: { find: checkEnchants, goal: { good: 1, fair: 0.75 } },
};

/** Runs the checks of a specialization for a player, and those for everybody. The most important one comes first. */
export function analyzePlayer(raid: FightRecord, guid: string, spec?: Spec): Finding[] {
  const record = recordPlayer(raid, guid, spec);
  const melee = limitToMelee(record);
  return [...(spec?.checks ?? []), ...COMMON_CHECKS]
    .filter((check) => isFor(check, record))
    .flatMap((check) => {
      const result = run(check.isMelee ? melee : record, check);
      const ability = findAbility(check);
      return result
        ? {
            ...result,
            check,
            spell: ability && findSpell(record, ability),
            rating: check.isInfo ? undefined : judge(check, result),
          }
        : [];
    });
}

/** Whether the player has the talents that a check is about. */
function isFor({ needs, excludedBy }: Check, { talents }: PlayerRecord): boolean {
  return (
    (needs === undefined || talents.has(needs)) &&
    (excludedBy === undefined || !talents.has(excludedBy))
  );
}

function run<Kind extends CheckKind>(
  record: PlayerRecord,
  check: Check<Kind> & { kind: Kind },
): Result | undefined {
  return METHODS[check.kind].find(record, check);
}

/** Somebody who had a single chance to use something can have kept it for later. */
function judge(check: Check, { value, possible }: Result): Rating {
  const rating = rate(value, findGoal(check));
  return check.kind === 'use' && possible === 1 && rating === 'poor' ? 'fair' : rating;
}

export function findGoal({ kind, goal }: Check): Goal {
  return goal ?? METHODS[kind].goal;
}

/** The ability that a check is about. Missing if it is not about a single one. */
export function findAbility(check: Check): Ability | undefined {
  if ('ability' in check) {
    return check.ability;
  }
  return 'aura' in check ? check.aura : undefined;
}
