import {
  BOSS,
  cast,
  death,
  debuff,
  hit,
  MAGE,
  OTHER_BOSS,
  shield,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import type { Defense } from '../defenses/defense';
import { after } from '../player-analysis/testing/invented-raid';
import { findGroup, type Influence } from './find-influences';
import {
  auraOf,
  BARRIER,
  GUARD,
  IDOL,
  POTION,
  RALLY,
  STANCE,
  survive,
  WEAKNESS,
} from './testing/invented-survival';

const [mage, warlock, boss, other] = [unit(MAGE), unit(WARLOCK), unit(BOSS), unit(OTHER_BOSS)];

/** From when to when each effect was there, in seconds, and how the log tells it. */
function read(influences: readonly Influence[]) {
  return influences.map(({ from, to, start, end, isLostInDeath }) => [
    ...[from / 1000, to / 1000, start.evidence, end.evidence],
    ...(isLostInDeath ? ['lost'] : []),
  ]);
}

describe('findPlayerInfluences', () => {
  it('tells who gave it, and whether it is personal or external from that', () => {
    const { influences } = survive(
      after(1, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(2, auraOf(BARRIER, 'APPLIED', mage, mage)),
      after(3, auraOf(GUARD, 'APPLIED', mage, mage)),
      after(4, auraOf({ name: 'Blink', auras: [1953] }, 'APPLIED', mage, mage)),
      after(5, auraOf(IDOL, 'APPLIED', mage, mage)),
      after(6, debuff('APPLIED', boss, mage)),
    );
    expect(
      influences.map(({ defense, group, provider }) => [defense?.key, group, provider.player]),
    ).toEqual([
      ['guard', 'external', WARLOCK],
      ['barrier', 'personal', MAGE],
      ['guard', 'personal', MAGE],
      [undefined, 'other', MAGE],
      ['idol', 'item', MAGE],
      ['sunder', 'risk', undefined],
    ]);
  });

  it('tells apart what the log has from what it only shows', () => {
    const { influences } = survive(
      after(0, cast(mage)),
      // It was already there at the pull.
      after(8, auraOf(STANCE, 'REMOVED', mage, mage)),
      after(10, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(20, auraOf(GUARD, 'REMOVED', warlock, mage)),
      after(50, auraOf(BARRIER, 'APPLIED', mage, mage)),
    );
    expect(read(influences)).toEqual([
      [0, 8, 'inferred', 'observed'],
      [10, 20, 'observed', 'observed'],
      [50, 60, 'observed', 'truncated'],
    ]);
  });

  it('ends with the death, although the log has the end right before the hit that killed', () => {
    const { influences } = survive(
      after(5, auraOf(BARRIER, 'APPLIED', mage, mage)),
      after(6, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(9, auraOf(GUARD, 'REMOVED', warlock, mage)),
      after(10, auraOf(BARRIER, 'REMOVED', mage, mage)),
      after(10.003, hit(boss, mage, { health: 0 }, { amount: 900 })),
      after(10.05, death(mage)),
    );
    expect(read(influences)).toEqual([
      [5, 10.05, 'observed', 'observed', 'lost'],
      [6, 9, 'observed', 'observed'],
    ]);
  });

  it('does not take a shield with nothing left for one that the death ended', () => {
    const { influences } = survive(
      after(5, shield('APPLIED', warlock, mage, 300)),
      after(10, shield('REMOVED', warlock, mage, 0)),
      after(10.003, hit(boss, mage, { health: 0 }, { amount: 900 })),
      after(10.05, death(mage)),
    );
    expect(read(influences)).toEqual([[5, 10, 'observed', 'observed']]);
  });

  it('carries nothing over to the next life without a proof', () => {
    const { influences } = survive(
      after(5, auraOf(BARRIER, 'APPLIED', mage, mage)),
      after(6, auraOf(STANCE, 'APPLIED', mage, mage)),
      after(7, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(10, hit(boss, mage, { health: 0 }, { amount: 900 })),
      after(10.05, death(mage)),
      after(20, cast(mage, { health: 300 })),
      // Only this event tells that the player still had it.
      after(25, auraOf(GUARD, 'REMOVED', warlock, mage)),
    );
    expect(influences.map(({ defense, from, to }) => [defense?.key, from, to])).toEqual([
      ['barrier', 5000, 10_050],
      ['stance', 6000, 10_050],
      ['guard', 7000, 10_050],
      ['stance', 20_000, 60_000],
      ['guard', 20_000, 25_000],
    ]);
  });
});

describe('findEnemyInfluences', () => {
  it('has what the enemies had that attacked the player', () => {
    const { influences } = survive(
      after(1, auraOf(WEAKNESS, 'APPLIED', warlock, boss)),
      after(2, auraOf(WEAKNESS, 'APPLIED', warlock, other)),
      after(3, auraOf(BARRIER, 'APPLIED', boss, boss)),
      after(5, hit(boss, mage)),
    );
    expect(
      influences.map(({ defense, group, span }) => [defense?.key, group, span.target.guid]),
    ).toEqual([
      ['weakness', 'attacker', BOSS],
      // What protects a player does nothing for the player if the boss has it.
      [undefined, 'other', BOSS],
    ]);
  });
});

describe('findGroup', () => {
  const OWN = { player: MAGE, unit: { guid: MAGE, name: '', flags: 0, raidFlags: 0 } };
  const FOREIGN = { player: WARLOCK, unit: { ...OWN.unit, guid: WARLOCK } };

  it('puts what is for everybody and what comes from things into groups of their own', () => {
    const groups = [RALLY, POTION, IDOL].map((defense) => findGroup(defense, OWN, MAGE));
    expect(groups).toEqual(['raid', 'consumable', 'item']);
    expect(findGroup(undefined, OWN, MAGE)).toBe('other');
  });

  it('guesses from the spell if the log does not tell the caster', () => {
    const find = (defense: Defense, provider: Parameters<typeof findGroup>[1]) =>
      findGroup(defense, provider, MAGE);
    expect(find(BARRIER, {})).toBe('personal');
    expect(find(GUARD, {})).toBe('external');
    expect(find(GUARD, FOREIGN)).toBe('external');
    expect(find(BARRIER, FOREIGN)).toBe('external');
  });
});
