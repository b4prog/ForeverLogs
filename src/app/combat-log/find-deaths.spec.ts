import { type Death, findDeaths } from './find-deaths';
import {
  at,
  BOSS,
  cast,
  combatantInfo,
  death,
  heal,
  hit,
  IMP,
  instakill,
  KILL,
  MAGE,
  melee,
  meleeLanded,
  NOBODY,
  START,
  state,
  unit,
  WARLOCK,
  WOLF,
} from './testing/invented-log';
import { readFight } from './testing/read-fight';

describe('findDeaths', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  /** An attack on the mage that shields absorbed completely. The log has no health for it. */
  const ABSORBED = `SPELL_MISSED,${boss},${mage},116,"Frostbolt",16,ABSORB,nil,509,565,nil,ST`;

  /** The same line, while the mage is a bear with twice as much health. */
  const asBear = (line: string) => line.replace(',1000,', ',2000,');

  /** Finds the deaths in a fight that has one of these events every second. */
  function find(...events: string[]): Death[] {
    const lines = events.map((fields, index) => at(101 + index, fields));
    return findDeaths(readFight(at(100, START), ...lines, at(160, KILL)).fight);
  }

  /** The amounts and the health of a recap, which are easier to compare without the rest. */
  function summarize(death?: Death) {
    return death?.recap.map(({ kind, amount, health }) => [
      kind,
      amount,
      health?.before,
      health?.after,
    ]);
  }

  it('tells who died, when and of what', () => {
    const blow = { amount: 700, overkill: 250, absorbed: 50, resisted: 30, critical: true };
    const killingBlow = {
      kind: 'damage',
      time: 1000,
      index: 1,
      player: MAGE,
      source: { guid: BOSS, name: 'Frost Warden', flags: 0xa48, raidFlags: 0x80000000 },
      spell: { id: 116, name: 'Frostbolt', school: 16 },
      amount: 750,
      absorbed: 50,
      overkill: 250,
      blocked: 0,
      resisted: 30,
      critical: true,
      health: { before: 450, after: 0, max: 1000 },
    };
    expect(find(hit(boss, mage, { health: 0 }, blow), death(mage))).toEqual([
      { time: 2000, index: 2, player: MAGE, killingBlow, recap: [killingBlow] },
    ]);
  });

  it('has what hurt and healed the player, with the health before and after', () => {
    const [first] = find(
      hit(boss, mage, { health: 700 }, { amount: 300 }),
      heal(warlock, mage, { amount: 250, overhealing: 50 }, { health: 900 }),
      hit(boss, mage, { health: 800 }, { amount: 100, absorbed: 400 }),
      meleeLanded(boss, mage, { amount: 1000, overkill: 200 }, { health: 0 }),
      death(mage),
    );
    expect(summarize(first)).toEqual([
      ['damage', 300, 1000, 700],
      ['healing', 200, 700, 900],
      ['damage', 500, 900, 800],
      ['damage', 1000, 800, 0],
    ]);
    expect(first?.recap[1]).toMatchObject({ source: { guid: WARLOCK }, overhealing: 50 });
    expect(first?.killingBlow).toBe(first?.recap[3]);
  });

  it('only has the last 10 seconds before the killing blow', () => {
    const { fight } = readFight(
      at(100, START),
      at(109.999, hit(boss, mage, { health: 900 }, { amount: 100 })),
      at(110, hit(boss, mage, { health: 700 }, { amount: 200 })),
      at(120, hit(boss, mage, { health: 0 }, { amount: 700 })),
      at(120.05, death(mage)),
      at(160, KILL),
    );
    expect(findDeaths(fight)).toMatchObject([
      { time: 20_050, recap: [{ time: 10_000 }, { time: 20_000 }] },
    ]);
  });

  it('counts a melee hit once', () => {
    const [first] = find(
      melee(boss, mage, { amount: 100 }),
      meleeLanded(boss, mage, { amount: 100 }, { health: 0 }),
      death(mage),
    );
    expect(first?.recap).toHaveLength(1);
  });

  it('leaves out what did nothing to the player', () => {
    const [first] = find(
      hit(boss, warlock, { health: 100 }),
      heal(warlock, mage, { amount: 300, overhealing: 300 }, { health: 1000 }),
      `SWING_MISSED,${boss},${mage},DODGE,nil`,
      hit(boss, mage, { health: 0 }, { amount: 1000 }),
      death(mage),
    );
    expect(summarize(first)).toEqual([['damage', 1000, 1000, 0]]);
  });

  it('keeps a hit that shields absorbed completely, with the health that the player had', () => {
    const [first] = find(
      cast(mage, { health: 600 }),
      ABSORBED,
      hit(boss, mage, { health: 0 }, { amount: 600 }),
      death(mage),
    );
    expect(summarize(first)).toEqual([
      ['damage', 509, 600, 600],
      ['damage', 600, 600, 0],
    ]);
  });

  it('blames the hit that took the last health, not those that still follow', () => {
    const [first] = find(
      hit(boss, mage, { health: 0 }, { amount: 500, overkill: 200 }),
      meleeLanded(unit(IMP), mage, { amount: 80 }, { health: 0 }),
      ABSORBED,
      death(mage),
    );
    expect(summarize(first)).toEqual([['damage', 500, 300, 0]]);
  });

  it.each([
    ['only has overkill', { amount: 500, overkill: 500 }],
    ['was absorbed', { amount: 0, absorbed: 100 }],
  ])('does not blame a hit that %s, because there was no health left', (_, blow) => {
    const [first] = find(
      cast(mage, { health: 900 }),
      hit(boss, mage, { health: 0 }, blow),
      death(mage),
    );
    expect(summarize(first)).toEqual([['unknown', 900, 900, 0]]);
  });

  it('does not blame a hit after which a heal still came', () => {
    const [first] = find(
      hit(boss, mage, { health: 0 }, { amount: 300 }),
      heal(warlock, mage, { amount: 200 }, { health: 200 }),
      meleeLanded(unit(IMP), mage, { amount: 200 }, { health: 0 }),
      death(mage),
    );
    expect(first?.killingBlow).toMatchObject({ source: { guid: IMP }, amount: 200 });
    expect(first?.recap).toHaveLength(3);
  });

  it('knows spells that kill whatever the health is', () => {
    const [first] = find(cast(mage, { health: 640 }), instakill(mage, mage), ABSORBED, death(mage));
    expect(first?.killingBlow).toMatchObject({
      kind: 'instakill',
      source: { guid: MAGE },
      spell: { name: 'Divine Intervention' },
      amount: 0,
      health: { before: 640, after: 0 },
    });
  });

  it('shows a loss that the log does not explain', () => {
    const [first] = find(
      cast(mage, { health: 900 }),
      cast(mage, { health: 750 }),
      heal(warlock, mage, { amount: 100 }, { health: 700 }),
      cast(mage, { health: 720 }),
      death(mage),
    );
    expect(summarize(first)).toEqual([
      ['unknown', 150, 900, 750],
      ['unknown', 150, 750, 600],
      ['healing', 100, 600, 700],
      ['unknown', 720, 720, 0],
    ]);
    expect(first?.killingBlow).toBe(first?.recap[3]);
  });

  it('does not show a loss when the maximum of the health changes', () => {
    const [first] = find(
      asBear(cast(mage, { health: 1500 })),
      // This has the health of the new maximum already.
      asBear(hit(boss, mage, { health: 1200 }, { amount: 100 })),
      ABSORBED,
      cast(mage, { health: 700 }),
      hit(boss, mage, { health: 0 }, { amount: 700 }),
      death(mage),
    );
    expect(summarize(first)).toEqual([
      ['damage', 100, 1300, 1200],
      ['damage', 509, 1200, 1200],
      ['damage', 700, 700, 0],
    ]);
    const [other] = find(
      cast(mage, { health: 900 }),
      cast(mage, { health: 600 }),
      // The maximum is still the same, so something hurt the mage.
      cast(mage, { health: 600 }),
      asBear(cast(mage, { health: 1200 })),
      asBear(hit(boss, mage, { health: 0 }, { amount: 1200 })),
      death(mage),
    );
    expect(summarize(other)).toEqual([
      ['unknown', 300, 900, 600],
      ['damage', 1200, 1200, 0],
    ]);
  });

  it('keeps the loss that killed a player when the maximum changes after it', () => {
    const [first] = find(
      asBear(cast(mage, { health: 1800 })),
      asBear(cast(mage, { health: 0 })),
      // Death ends the bear form.
      cast(mage, { health: 0 }),
      death(mage),
    );
    expect(summarize(first)).toEqual([['unknown', 1800, 1800, 0]]);
  });

  it('finds a death without any health in the log before it', () => {
    const [first] = find(ABSORBED, death(mage));
    expect(first?.killingBlow).toMatchObject({ kind: 'unknown', time: 2000, amount: 0 });
    expect(summarize(first)).toEqual([
      ['damage', 509, undefined, undefined],
      ['unknown', 0, undefined, undefined],
    ]);
    expect(find(instakill(mage, mage), death(mage))).toMatchObject([
      { killingBlow: { kind: 'instakill' } },
    ]);
  });

  it('tells what the environment did', () => {
    const lava = 'Lava,400,400,-1,4,0,0,0,nil,nil,nil';
    const [first] = find(
      `ENVIRONMENTAL_DAMAGE,${NOBODY},${mage},${state(mage, { health: 0 })},${lava}`,
      death(mage),
    );
    expect(first?.killingBlow).toMatchObject({ environment: 'Lava', amount: 400 });
  });

  it('finds every death of a player who came back to life, each with its own recap', () => {
    const deaths = find(
      hit(boss, mage, { health: 0 }, { amount: 900 }),
      death(mage),
      hit(boss, warlock, { health: 0 }, { amount: 800 }),
      death(warlock),
      heal(warlock, mage, { amount: 100 }, { health: 300 }),
      hit(boss, mage, { health: 0 }, { amount: 300 }),
      death(mage),
    );
    expect(deaths.map(({ player, time }) => [player, time])).toEqual([
      [MAGE, 2000],
      [WARLOCK, 4000],
      [MAGE, 7000],
    ]);
    expect(summarize(deaths[2])).toEqual([
      ['healing', 100, 200, 300],
      ['damage', 300, 300, 0],
    ]);
  });

  describe('of a priest with Spirit of Redemption', () => {
    const PRIEST = 'Player-5001-0B0B0B0B';
    const priest = unit(PRIEST);
    const deadly = { amount: 900, overkill: 100 };
    const blow = hit(boss, priest, { health: 0 }, deadly);
    const allMana = '0,500,500,0';
    /** The spirit heals for free, and has all its health and mana. */
    const spirit = cast(priest, { health: 1000, power: allMana });

    /** An event, and how many seconds after the pull it comes. */
    type Timed = [second: number, fields: string];

    /** Finds the deaths in a fight with these events. The log lists a mage and the priest. */
    function findIn(...events: Timed[]): Death[] {
      const infos = [combatantInfo(MAGE, 1482), combatantInfo(PRIEST, 1487)];
      const list = infos.map((info) => at(100, info));
      const lines = events.map(([second, fields]) => at(100 + second, fields));
      return findDeaths(readFight(at(100, START), ...list, ...lines, at(160, KILL)).fight);
    }

    function findTimes(...events: Timed[]): number[] {
      return findIn(...events).map(({ time }) => time / 1000);
    }

    it.each([
      ['does nothing', []],
      ['heals', [12, 20, 24.9]],
    ])('does not count the end of a spirit that %s', (_, heals: number[]) => {
      const casts = heals.map((second): Timed => [second, spirit]);
      const events: Timed[] = [[10, blow], [10, death(priest)], ...casts, [25.05, death(priest)]];
      const [first, ...others] = findIn(...events);
      expect(first).toMatchObject({ time: 10_000, killingBlow: { kind: 'damage', amount: 900 } });
      expect(others).toEqual([]);
      const back = cast(priest, { health: 300, power: '0,200,500,0' });
      const [, second] = findIn(...events, [27, back], [28, blow], [28, death(priest)]);
      expect(second).toMatchObject({ time: 28_000, killingBlow: { kind: 'damage', amount: 900 } });
      // The health of the spirit is no loss of the next life.
      expect(summarize(second)).not.toContainEqual(['unknown', 700, 1000, 300]);
    });

    it.each([
      ['does not have all the health', cast(priest, { health: 990, power: allMana })],
      ['does not have all the mana', cast(priest, { health: 1000, power: '0,490,500,0' })],
      ['is killed by the first hit', hit(boss, priest, { health: 0, power: allMana }, deadly)],
    ])('counts another death soon after the first if the priest %s', (_, event) => {
      expect(findTimes([10, death(priest)], [15, event], [18, death(priest)])).toEqual([10, 18]);
    });

    it('counts another death that is too late for the end of a spirit', () => {
      expect(findTimes([10, death(priest)], [26.1, death(priest)])).toEqual([10, 26.1]);
    });

    it('counts every death of anybody else, whatever the log has in between', () => {
      const healthy = cast(mage, { health: 1000, power: allMana });
      expect(findTimes([10, death(mage)], [25, death(mage)])).toEqual([10, 25]);
      expect(findTimes([10, death(mage)], [20, healthy], [25, death(mage)])).toEqual([10, 25]);
    });
  });

  it('leaves out Feign Death and the deaths of anyone but players', () => {
    const deaths = find(
      hit(boss, mage, { health: 500 }),
      death(mage, { feigned: true }),
      death(boss),
      death(unit(WOLF, '0x1112')),
    );
    expect(deaths).toEqual([]);
  });

  it('counts a death just after the end of the fight as at its end', () => {
    const lines = [
      at(100, START),
      at(159, hit(boss, mage, { health: 100 })),
      at(160, KILL),
      at(160.001, hit(boss, mage, { health: 0 }, { amount: 100 })),
      at(160.03, death(mage)),
    ];
    expect(findDeaths(readFight(...lines).fight)).toMatchObject([
      { time: 60_000, killingBlow: { time: 60_000 }, recap: [{ time: 59_000 }, { time: 60_000 }] },
    ]);
  });
});
