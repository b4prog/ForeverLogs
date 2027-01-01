import type { Spell, Unit } from '../combat-log/log-event';
import type { Defense } from '../defenses/defense';
import { describeEffects, findFamily } from '../defenses/describe-defense';
import { formatWhole } from '../fight/format-number';
import { nameUnit, type Players } from '../fight/group-hits';
import { findActiveTime } from '../survival-analysis/find-active-time';
import type { Influence } from '../survival-analysis/find-influences';
import type { PlayerSurvival, SurvivalRecord } from '../survival-analysis/survival-record';
import {
  describeActiveTime,
  describeEvidence,
  nameEffect,
  nameProvider,
} from './describe-survival';

/** A spell of the fight that has something to do with the player, or that somebody cast. */
export interface SpellRow {
  spellId: number;
  name: string;
  /** What it does. Empty if the catalog does not have it. */
  text: string;
  /** Where the catalog has it, or what the log shows of it. */
  family: string;
  /** Who did it. */
  providers: string;
  /** How long it was active, or how often it happened. */
  amount: string;
  evidence: string;
  /** Whether the catalog has it. */
  isKnown: boolean;
}

/** What a fight has of a single spell. */
interface SpellRecord {
  spell: Spell;
  defense?: Defense;
  influences: Influence[];
  providers: Set<string>;
  hits: number;
  heals: number;
  casts: number;
}

/** Lists all spells by their ID, with those that the catalog has first and then by name. */
export function listSpells(
  survival: PlayerSurvival,
  { record, defenses }: SurvivalRecord,
  players: Players,
): SpellRow[] {
  const records = new Map<number, SpellRecord>();
  const open = (spell: Spell, provider: string) => {
    const known = records.get(spell.id) ?? {
      ...{ spell, influences: [], providers: new Set<string>() },
      ...{ hits: 0, heals: 0, casts: 0 },
    };
    known.providers.add(provider);
    records.set(spell.id, known);
    return known;
  };
  const nameSource = (source?: Unit) => nameUnit(source, players).name;
  for (const influence of survival.influences) {
    const entry = open(influence.span.spell, nameProvider(influence.provider, players));
    entry.influences.push(influence);
    entry.defense ??= influence.defense;
  }
  for (const { spell, defense, provider } of survival.uses) {
    open(spell, nameProvider(provider, players)).defense ??= defense;
  }
  for (const { spell, source } of survival.impacts) {
    if (spell) {
      open(spell, nameSource(source)).hits++;
    }
  }
  for (const { spell, provider } of survival.recoveries) {
    const entry = open(spell, nameProvider(provider, players));
    entry.heals++;
    entry.defense ??= defenses.heals.get(spell.id);
  }
  for (const { spell, source } of record.casts.filter(({ isFinished }) => isFinished)) {
    open(spell, nameSource(source)).casts++;
  }
  return [...records.values()]
    .map((entry) => describeSpell(entry, survival))
    .sort(
      (one, other) =>
        Number(other.isKnown) - Number(one.isKnown) || one.name.localeCompare(other.name),
    );
}

function describeSpell(entry: SpellRecord, survival: PlayerSurvival): SpellRow {
  const { spell, defense, influences, providers } = entry;
  return {
    spellId: spell.id,
    name: nameEffect(spell.name, defense),
    text: defense ? describeEffects(defense) : '',
    family: defense ? findFamily(defense) : 'Not in the catalog',
    providers: [...providers].join(', '),
    amount:
      influences.length > 0
        ? describeActiveTime(findActiveTime(influences, survival))
        : countEvents(entry),
    evidence: defense ? describeEvidence(defense) : 'The site does not know what it does',
    isKnown: defense !== undefined,
  };
}

/** Such as `3 hits, 5 casts`. */
function countEvents({ hits, heals, casts }: SpellRecord): string {
  return Object.entries({ hit: hits, heal: heals, cast: casts })
    .filter(([, count]) => count > 0)
    .map(([name, count]) => `${formatWhole(count)} ${count === 1 ? name : `${name}s`}`)
    .join(', ');
}

/**
 * Finds the spells with this text in their name, or with this ID. Without a text, these are the ones that the catalog
 * has, and before them those of the given IDs that it does not have. An ID that the fight does not have still gets a
 * row, because the visitor can look for it in other fights.
 */
export function searchSpells(
  spells: readonly SpellRow[],
  text: string,
  always: readonly number[] = [],
): SpellRow[] {
  const wanted = text.trim().toLowerCase();
  if (wanted === '') {
    const rows = new Map(spells.map((row) => [row.spellId, row]));
    const others = always
      .map((spellId) => rows.get(spellId) ?? makeUnseen(spellId))
      .filter(({ isKnown }) => !isKnown);
    return [...others, ...spells.filter(({ isKnown }) => isKnown)];
  }
  const found = spells.filter(
    ({ name, spellId }) => name.toLowerCase().includes(wanted) || spellId.toString() === wanted,
  );
  return found.length === 0 && /^[1-9]\d{0,8}$/.test(wanted) ? [makeUnseen(Number(wanted))] : found;
}

function makeUnseen(spellId: number): SpellRow {
  return {
    spellId,
    name: `Spell ${spellId.toString()}`,
    ...{ text: '', family: '', providers: '', amount: 'Not in this try', evidence: '' },
    isKnown: false,
  };
}
