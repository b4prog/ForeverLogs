import { PHYSICAL } from '../combat-log/school';
import {
  BOSS,
  cast,
  death,
  debuff,
  heal,
  hit,
  IMP,
  MAGE,
  meleeLanded,
  shield,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import type { Defense } from '../defenses/defense';
import { after } from '../player-analysis/testing/invented-raid';
import type { PlayerSurvival } from '../survival-analysis/survival-record';
import {
  auraOf,
  BARRIER,
  GUARD,
  IDOL,
  recordSurvival,
} from '../survival-analysis/testing/invented-survival';
import {
  describeActive,
  describeActiveTime,
  describeChange,
  describeEvidence,
  describeHealth,
  describeHit,
  describeInfluence,
  describeRecovery,
  describeStep,
  describeTimes,
  describeUse,
  nameAbility,
  nameEffect,
  nameProvider,
  nameSource,
  spellOf,
} from './describe-survival';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

function record(...events: string[]) {
  const raid = recordSurvival(events);
  const players = new Map(raid.fight.players.map((player) => [player.guid, player]));
  return { players, survival: raid.findPlayer(MAGE) };
}

/** Finds the only attack on the mage, with the names of the players. */
function attack(event: string) {
  const { players, survival } = record(after(5, event));
  const [impact] = survival.impacts;
  if (!impact) {
    throw new Error('The log does not have this attack');
  }
  return { impact, players };
}

describe('what the view says about an attack', () => {
  it('has the damage and everything that belongs to it', () => {
    const details = { amount: 1200, critical: true, resisted: 100, overkill: 250 };
    const { impact, players } = attack(hit(boss, mage, {}, details));
    expect(describeHit(impact)).toBe('1,200 damage, critical, 100 resisted, 250 overkill');
    expect([nameAbility(impact, players), nameSource(impact, players), spellOf(impact)]).toEqual([
      ...['Frostbolt', 'Frost Warden', 116],
    ]);
  });

  it.each([
    ['DODGE', 'dodged'],
    ['PARRY', 'parried'],
    ['MISS', 'missed'],
    ['IMMUNE', 'immune'],
  ])('tells why an attack had no effect: %s', (type, text) => {
    expect(describeHit(attack(`SWING_MISSED,${boss},${mage},${type},nil`).impact)).toBe(text);
  });

  it('tells how much of an avoided attack was resisted or blocked', () => {
    const missed = `SPELL_MISSED,${boss},${mage},20,"Slam",1,RESIST,nil,300,ST`;
    expect(describeHit(attack(missed).impact)).toBe('resisted, 300 resisted');
  });

  it('has neither a spell nor an icon for a blow', () => {
    const { impact, players } = attack(meleeLanded(boss, mage, { school: PHYSICAL }));
    expect([nameAbility(impact, players), spellOf(impact)]).toEqual(['Melee', 0]);
  });

  it('has the health before and after it, or says that it is unknown', () => {
    const { impact } = attack(hit(boss, mage, { health: 300 }, { amount: 900 }));
    expect(describeChange(impact.health)).toBe('1,200 → 300');
    expect(describeChange()).toBe('Unknown');
  });
});

describe('what the view says about health', () => {
  const STEP = { from: 0, to: 1000, health: 600, max: 1200, absorb: 0, isEstimate: false };

  it('only has a percentage with a maximum', () => {
    expect(describeHealth(600, 1200)).toBe('600 of 1,200 (50.0%)');
    expect(describeHealth(600)).toBe('600');
  });

  it('marks an estimate, and has nothing for an unknown time', () => {
    expect(describeStep(STEP)).toBe('600 of 1,200 (50.0%)');
    expect(describeStep({ ...STEP, isEstimate: true })).toBe('≈ 600 of 1,200 (50.0%)');
    expect(describeStep()).toBe('Unknown');
  });
});

describe('what the view says about those who help', () => {
  it('names the player, or what belongs to a player', () => {
    const { players } = record();
    const imp = { guid: IMP, name: 'Zigfip', flags: 0, raidFlags: 0 };
    expect(nameProvider({ unit: imp, player: WARLOCK }, players)).toBe(
      'Zigfip of Morthan Duskweaver',
    );
    expect(nameProvider({}, players)).toBe('Unknown');
  });

  it('tells how much a heal healed', () => {
    const { survival, players } = record(
      after(5, heal(warlock, mage, { amount: 800, overhealing: 200, critical: true })),
    );
    const [recovery] = survival.recoveries;
    expect(recovery && describeRecovery(recovery)).toBe('600 healed, critical, 200 overhealing');
    expect(recovery && nameProvider(recovery.provider, players)).toBe('Morthan Duskweaver');
  });

  it('tells who used something, and if nobody knows whom it reached', () => {
    const { survival, players } = record(
      after(5, heal(mage, mage, { spell: '9007,"Potion of Moss",1', amount: 400 })),
      after(8, cast(warlock, {}, { spell: '9008,"Rallying Song",1' })),
    );
    expect(survival.uses.map((use) => describeUse(use, players))).toEqual([
      '400 healed, from Ilvara Dawnwhisper',
      'used, from Morthan Duskweaver, and the log does not tell who was in range',
    ]);
  });
});

describe('what the view says about an effect', () => {
  const influencesOf = ({ influences }: PlayerSurvival) => influences.map(describeTimes);

  it('adds the name of an item to what the log calls its effect', () => {
    expect(nameEffect('Ironbound', IDOL)).toBe('Ironbound (Idol of Iron)');
    expect(nameEffect('Idol of Iron', IDOL)).toBe('Idol of Iron');
    expect(nameEffect('Barrier', BARRIER)).toBe('Barrier');
    expect(nameEffect('Invented Blessing')).toBe('Invented Blessing');
  });

  it('tells whether the log has its start and its end', () => {
    const { survival } = record(
      // The first one only ends here, so the player had it from before the pull.
      after(3, auraOf(BARRIER, 'REMOVED', mage, mage)),
      after(5, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(8, auraOf(GUARD, 'REMOVED', warlock, mage)),
      after(50, auraOf(GUARD, 'APPLIED', warlock, mage)),
    );
    expect(influencesOf(survival)).toEqual([
      'before the pull to 0:03.000',
      '0:05.000 to 0:08.000',
      '0:50.000 to the end of the fight',
    ]);
  });

  it('tells that a death ended it', () => {
    const { survival } = record(
      after(5, auraOf(GUARD, 'APPLIED', warlock, mage)),
      after(20, death(mage)),
    );
    expect(influencesOf(survival)).toEqual(['0:05.000 to the death']);
  });

  it('has the stacks at a time, if it ever had more than one', () => {
    const { survival, players } = record(
      after(2, debuff('APPLIED', boss, mage)),
      after(4, debuff('APPLIED_DOSE', boss, mage, 2)),
      after(6, debuff('REMOVED', boss, mage)),
    );
    const [influence] = survival.influences;
    const read = (time: number) => influence && describeInfluence(influence, players, time);
    // The log only tells the stacks from the second one on.
    expect(read(3000)).toBe('from Frost Warden, 0:02.000 to 0:06.000, 1 stack');
    expect(read(5000)).toBe('from Frost Warden, 0:02.000 to 0:06.000, 2 stacks');
  });

  it('has the size that the log tells for a shield, and else that of the catalog', () => {
    const { survival } = record(
      after(3, shield('REMOVED', warlock, mage, 100)),
      after(5, shield('APPLIED', warlock, mage, 1166)),
      after(9, shield('REFRESH', warlock, mage, 1200)),
    );
    const [before, influence] = survival.influences;
    expect(before && describeActive(before, 2000)).toBe('absorbs 300 damage');
    expect(influence && describeActive(influence, 6000)).toBe('absorbs 1,166 damage');
    expect(influence && describeActive(influence, 9000)).toBe('absorbs 1,200 damage');
  });

  it('tells where the site knows it from, and what is not clear', () => {
    const doubt = 'It can also work against magic.';
    expect(describeEvidence(BARRIER)).toBe('Confirmed in logs');
    expect(describeEvidence({ ...GUARD, doubt } satisfies Defense)).toBe(
      `From the data of the game, in no log yet. Not clear: ${doubt}`,
    );
  });

  it('has the part of the time in which the player was alive', () => {
    expect(describeActiveTime({ active: 15_000, alive: 60_000 })).toBe('25.0% of 1:00');
    expect(describeActiveTime({ active: 0, alive: 0 })).toBe('0.0% of 0:00');
  });
});
