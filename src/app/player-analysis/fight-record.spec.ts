import {
  aura,
  BOSS,
  cast,
  combatantInfo,
  death,
  hit,
  IMP,
  MAGE,
  melee,
  meleeLanded,
  OTHER_BOSS,
  unit,
  WARLOCK,
  WIPE,
} from '../combat-log/testing/invented-log';
import { after, inSeconds, inventRaid } from './testing/invented-raid';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

describe('FightRecord', () => {
  it('knows when the raid could hurt an enemy', () => {
    const fighting = [
      ...[after(2, hit(mage, boss)), after(8, hit(warlock, boss))],
      ...[after(20, melee(mage, boss)), after(24, `SWING_MISSED,${mage},${boss},DODGE,nil`)],
    ];
    const others = [
      // A poison and thorns go on without the player, and enemies also attack.
      after(12, hit(mage, boss).replace('SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE')),
      after(13, hit(mage, boss).replace('SPELL_DAMAGE', 'DAMAGE_SHIELD')),
      after(14, hit(boss, mage)),
      ...[after(15, hit(mage, unit(IMP, '0xa18'))), after(16, hit(mage, warlock))],
    ];
    const raid = inventRaid(others, { fighting });
    expect(inSeconds(raid.fighting)).toEqual([
      [2, 8.001],
      [20, 24.001],
    ]);
    expect(inSeconds(raid.fightingClose)).toEqual([[20, 24.001]]);
  });

  it('counts an attack that takes the place of a swing as one', () => {
    const strike = hit(mage, boss, {}, { spell: '25286,"Heroic Strike",1' });
    const raid = inventRaid([
      ...[after(1, melee(mage, boss)), after(3, strike), after(5, hit(mage, boss))],
      after(6, melee(warlock, boss)),
    ]);
    expect(raid.swings.get(MAGE)).toEqual([1000, 3000]);
    expect(raid.swings.get(WARLOCK)).toEqual([6000]);
  });

  it('knows when enemies attacked each player with a weapon', () => {
    const raid = inventRaid([
      // The log has this hit twice.
      ...[after(1, melee(boss, mage)), after(1, meleeLanded(boss, mage))],
      after(3, `SWING_MISSED,${boss},${mage},PARRY,nil`),
      after(5, hit(boss, mage)),
      after(7, meleeLanded(warlock, mage)),
      after(9, meleeLanded(boss, warlock)),
    ]);
    expect(raid.attacks.get(MAGE)).toEqual([1000, 3000]);
    expect(raid.attacks.get(WARLOCK)).toEqual([9000]);
  });

  it('knows when the raid fell apart', () => {
    const deaths = [after(1, cast(mage)), after(30, death(warlock)), after(40, death(mage))];
    expect(inventRaid(deaths, { end: WIPE }).collapse).toBe(30_000);
    expect(inventRaid(deaths).collapse).toBe(60_000);
    expect(inventRaid([], { end: WIPE }).collapse).toBe(60_000);
  });

  it('finds a spell as the log has it, with its highest rank', () => {
    const spells = [205, 116].map((id, index) =>
      after(index, cast(mage, {}, { spell: `${id.toString()},"Frostblitz",16` })),
    );
    const raid = inventRaid(spells);
    const frostbolt = { name: 'Frostbolt', ids: [116, 205, 837] };
    expect(raid.findSpell(frostbolt)).toEqual({ id: 205, name: 'Frostblitz', school: 16 });
    expect(raid.findSpell({ name: 'Blizzard', ids: [10] })).toBeUndefined();
  });

  it('finds when a player had any rank of a buff', () => {
    const raid = inventRaid([
      after(5, aura('APPLIED', mage, mage, 901)),
      after(10, aura('REMOVED', mage, mage, 901)),
      after(8, aura('APPLIED', mage, mage, 902)),
      after(20, aura('REMOVED', mage, mage, 902)),
      after(30, aura('APPLIED', mage, warlock, 901)),
    ]);
    const buff = { name: 'Ice Form', ids: [901, 902] };
    expect(inSeconds(raid.findBuff(MAGE, buff))).toEqual([[5, 20]]);
    expect(inSeconds(raid.findBuff(WARLOCK, buff))).toEqual([[30, 60]]);
    expect(raid.findBuff(MAGE)).toEqual([]);
  });

  it('finds when one of the bosses had little health', () => {
    const fighting = [
      ...[after(1, hit(mage, boss, { health: 500 })), after(10, hit(mage, boss, { health: 199 }))],
      after(20, hit(mage, boss, { health: 0 })),
      after(15, hit(mage, unit(OTHER_BOSS), { health: 150 })),
      after(40, hit(mage, unit(OTHER_BOSS), { health: 900 })),
      after(50, hit(mage, unit(IMP), { health: 10, level: 61 })),
    ];
    const raid = inventRaid([], { fighting });
    expect(inSeconds(raid.findLowHealth(0.2))).toEqual([[10, 40]]);
    expect(raid.findLowHealth(0.1)).toEqual([]);
  });

  it('has what the log tells about each player at the pull', () => {
    const raid = inventRaid([after(0, combatantInfo(MAGE, 1482))]);
    expect(raid.infos.get(MAGE)?.specializationId).toBe(1482);
    expect(raid.infos.has(WARLOCK)).toBe(false);
  });
});
