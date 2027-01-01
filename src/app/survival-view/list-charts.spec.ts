import {
  BOSS,
  cast,
  death,
  heal,
  hit,
  MAGE,
  meleeLanded,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import { recordSurvival } from '../survival-analysis/testing/invented-survival';
import {
  type Chart,
  drawDamageChart,
  drawHealChart,
  drawHealthChart,
  nameWindow,
} from './list-charts';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

function record(...events: string[]) {
  const raid = recordSurvival(events);
  const players = new Map(raid.fight.players.map((player) => [player.guid, player]));
  return { players, survival: raid.findPlayer(MAGE) };
}

function pathOf({ shapes }: Chart, kind: string): string | undefined {
  return shapes.find((shape) => shape.kind === kind)?.path;
}

describe('drawHealthChart', () => {
  const POINTS = { isPercent: false, hasShields: true };

  it('shows the health in steps, with what is left in shields above it', () => {
    const { survival } = record(
      after(2, cast(mage, { health: 1000, maxHealth: 2000, absorb: 500 })),
      after(4, hit(boss, mage, { health: 500, maxHealth: 2000 })),
      after(6, cast(mage, { health: 500, maxHealth: 2000 })),
    );
    const chart = drawHealthChart(survival, POINTS);
    expect(chart.top).toBe(2000);
    expect(pathOf(chart, 'maximum')).toMatch(/^M2000,0H4000V0H/);
    expect(pathOf(chart, 'low')).toMatch(/^M4000,100V75H/);
    expect(pathOf(chart, 'shield')).toMatch(/^M2000,50V25H4000V50Z/);
    expect(chart.keys.map(({ name }) => name)).toEqual(['Maximum', 'Below 30%', 'Left in shields']);
    expect(chart.summary).toBe('The lowest while alive was 500 of 2,000 (25.0%) at 0:04.000');
    expect(pathOf(drawHealthChart(survival, { ...POINTS, hasShields: false }), 'shield')).toBe('');
  });

  it('reads the health at a time, a gap and a death', () => {
    const { survival } = record(
      after(2, cast(mage, { health: 1000, maxHealth: 2000, absorb: 500 })),
      after(4, cast(mage, { health: 1000, maxHealth: 2000 })),
      after(20, hit(boss, mage, { health: 0, maxHealth: 2000 })),
      after(20.05, death(mage)),
    );
    const { read } = drawHealthChart(survival, POINTS);
    expect(read(3000, 0)).toBe('1,000 of 2,000 (50.0%), 500 left in shields');
    // Before the next event, the player lost health without a line in the log. So nobody knows when.
    expect(read(6000, 0)).toBe('≈ 1,000 of 2,000 (50.0%)');
    expect(read(15_000, 0)).toBe('Unknown');
    expect(read(30_000, 0)).toBe('Dead');
  });

  it('only has a part of the maximum where the log tells the maximum', () => {
    const { survival } = record(
      after(2, cast(mage, { health: 600, maxHealth: 0 })),
      after(4, cast(mage, { health: 600, maxHealth: 800 })),
      after(7, cast(mage, { health: 600, maxHealth: 800 })),
    );
    const percent = drawHealthChart(survival, { isPercent: true, hasShields: true });
    expect(percent).toMatchObject({ top: 1, ticks: [0, 0.5, 1], isPercent: true });
    expect(pathOf(percent, 'line')).toBe('M4000,25H7000V25H7000');
    // The points are there without a maximum, too.
    expect(pathOf(drawHealthChart(survival, POINTS), 'line')).toMatch(/^M2000,25H4000V25H7000/);
    expect(percent.read(3000, 0)).toBe('600');
  });

  it('says so if the log never has the health', () => {
    const chart = drawHealthChart(record(after(5, death(mage))).survival, POINTS);
    expect(chart.summary).toBe('The log does not tell the health of this player');
    expect(chart.shapes.every(({ path }) => path === '')).toBe(true);
  });
});

describe('drawDamageChart', () => {
  const EVENTS = [
    after(0, hit(boss, mage, {}, { amount: 900 })),
    after(1, hit(boss, mage, {}, { amount: 600 })),
    after(3, meleeLanded(boss, mage, { amount: 1200, absorbed: 300 })),
    after(8, `SWING_MISSED,${boss},${mage},DODGE,nil`),
  ];

  function draw(window: number, isMarked = false) {
    const { survival, players } = record(...EVENTS);
    return drawDamageChart(survival.covers, {
      ...{ window, duration: 60_000, players },
      isMarked: ({ impact }) => isMarked && !impact.spell,
    });
  }

  it('shows each hit with what shields absorbed of it, and attacks without an effect', () => {
    const chart = draw(0);
    expect(chart.top).toBe(1500);
    const [damage, absorbed, avoided] = ['damage', 'absorbed', 'avoided'].map(
      (kind) => chart.shapes.find((shape) => shape.kind === kind && shape.isFaded)?.path,
    );
    expect(damage).toBe('M0,100V40M1000,100V60M3000,100V20');
    expect(absorbed).toBe('M3000,20V0');
    expect(avoided).toBe('M8000,100V92');
    expect(pathOf(chart, 'pressure')).toBe('');
    expect(chart.keys.map(({ name }) => name)).toEqual(['Each hit', 'Absorbed', 'Avoided']);
  });

  it('has a line for the damage of the last seconds, which never rises before a hit', () => {
    const chart = draw(3);
    // At the third hit, this is (600 + 1,500) / 3. The first hit is just too long ago.
    expect(chart.read(3000, 0)).toBe('0:03.000 Melee, 1,500 damage, 300 absorbed · 700 per second');
    expect(chart.read(2999, 0)).toBe('500 per second');
    expect(chart.keys.at(-1)?.name).toBe('Per second, last 3 s');
  });

  it('has the same hits whatever the time window is, on the scale that the line needs', () => {
    const [short, long] = [draw(0.5), draw(10)];
    expect([short.top, long.top]).toEqual([3000, 1500]);
    expect(short.read(3000, 0)).toBe(
      '0:03.000 Melee, 1,500 damage, 300 absorbed · 3,000 per second',
    );
    expect(long.read(3000, 0)).toBe('0:03.000 Melee, 1,500 damage, 300 absorbed · 300 per second');
    expect(short.keys.at(-1)?.name).toBe('Per second, last 0.5 s');
  });

  it('keeps the other hits in sight when an ability stands out', () => {
    const hits = draw(0, true).shapes.filter(({ kind }) => kind === 'damage');
    expect(hits).toEqual([
      { kind: 'damage', path: 'M0,100V40M1000,100V60', isFaded: true },
      { kind: 'damage', path: 'M3000,100V20', isFaded: false },
    ]);
  });
});

describe('drawHealChart', () => {
  it('keeps the own healing, that of others and what was too much apart', () => {
    const { survival, players } = record(
      after(1, heal(mage, mage, { amount: 100 })),
      after(2, heal(warlock, mage, { amount: 400, overhealing: 100 })),
    );
    const chart = drawHealChart(survival.recoveries, players);
    expect(chart.top).toBe(400);
    expect(chart.shapes).toEqual([
      { kind: 'own', path: 'M1000,100V75' },
      { kind: 'other', path: 'M2000,100V25' },
      { kind: 'over', path: 'M2000,25V0' },
    ]);
    expect(chart.summary).toBe('100 from the player, 300 from others, 100 overhealing');
    expect(chart.read(2010, 50)).toBe(
      '0:02.000 Heal from Morthan Duskweaver, 300 healed, 100 overhealing',
    );
    expect(chart.read(9000, 50)).toBeUndefined();
  });
});

describe('nameWindow', () => {
  it('only has a decimal if it needs one', () => {
    expect([0.5, 3, 10].map(nameWindow)).toEqual(['0.5 s', '3 s', '10 s']);
  });
});
