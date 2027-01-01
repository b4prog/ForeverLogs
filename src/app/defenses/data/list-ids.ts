import type { Defense } from '../defense';

/** A defense without its origin, which is the same for everything in a file. */
export type DefenseData = Omit<Defense, 'origin'>;

/** For a spell whose aura has the ID of the cast, as most have. Each rank has its own ID. */
export function withAura(...ids: number[]): Pick<Defense, 'casts' | 'auras'> {
  return { casts: ids, auras: ids };
}

/** For a heal with the ID of its cast. */
export function withHeal(...ids: number[]): Pick<Defense, 'casts' | 'heals'> {
  return { casts: ids, heals: ids };
}

/** For an aura that heals, when nobody casts it under the same ID. */
export function withTicks(...ids: number[]): Pick<Defense, 'auras' | 'heals'> {
  return { auras: ids, heals: ids };
}

/** For a spell whose aura heals, all with the same ID. */
export function withAuraAndTicks(...ids: number[]): Pick<Defense, 'casts' | 'auras' | 'heals'> {
  return { casts: ids, auras: ids, heals: ids };
}
