import type { SlowSpells } from '../combat-log/find-casts';
import type { KnownBoss } from './mechanic';

/** Finds the spells that a boss takes so long to cast that the site has to know it. */
export function findSlowSpells(boss: KnownBoss | undefined): SlowSpells {
  const signals = (boss?.mechanics ?? []).flatMap(({ signal }) => signal ?? []);
  return new Map(
    signals.flatMap((signal): [id: number, castTime: number][] => {
      const castTime = signal.kind === 'cast' ? signal.castTime : undefined;
      return castTime === undefined ? [] : signal.spells.map((id) => [id, castTime]);
    }),
  );
}
