import type { HealthStep } from '../survival-analysis/find-health';
import {
  drawBars,
  drawBlock,
  drawHealth,
  drawPressure,
  drawTick,
  findHighestBar,
  joinBars,
} from './draw-tracks';

describe('drawHealth', () => {
  const STEP: HealthStep = { from: 0, to: 1000, health: 50, absorb: 0, isEstimate: false };
  const draw = (...steps: Partial<HealthStep>[]) =>
    drawHealth(
      steps.map((step) => ({ ...STEP, ...step })),
      ({ health, max }) => (max === 0 ? undefined : health / 100),
    );

  it('goes up and down where the next step follows at once', () => {
    const { known, estimate, area } = draw({}, { from: 1000, to: 3000, health: 100 });
    expect(known).toBe('M0,50H1000V0H3000');
    expect(estimate).toBe('');
    expect(area).toBe('M0,100V50H1000V100ZM1000,100V0H3000V100Z');
  });

  it('has a gap where the log does not tell the health', () => {
    expect(draw({}, { from: 4000, to: 5000 }).known).toBe('M0,50H1000M4000,50H5000');
  });

  it('leaves out what has no height', () => {
    expect(draw({ max: 0 })).toEqual({ known: '', estimate: '', area: '' });
  });

  it('keeps apart what is only an estimate, but still leads to the next step', () => {
    const { known, estimate } = draw(
      { to: 2000, isEstimate: true },
      { from: 2000, to: 3000, health: 25 },
    );
    expect(estimate).toBe('M0,50H2000');
    expect(known).toBe('M0,50H0M2000,75H3000');
  });
});

describe('drawBlock', () => {
  it('has the height of its part, above another one if there is any', () => {
    expect(drawBlock({ from: 5, to: 9, height: 0.25 })).toBe('M5,100V75H9V100Z');
    expect(drawBlock({ from: 5, to: 9, height: 0.25 }, 0.125)).toBe('M5,87.5V75H9V87.5Z');
  });
});

describe('drawTick', () => {
  it('goes up from the bottom', () => {
    expect(drawTick(5)).toBe('M5,100V0');
    expect(drawTick(5, 0.4)).toBe('M5,100V60');
  });
});

describe('drawPressure', () => {
  it('only rises and falls where the sum changes', () => {
    const steps = [
      { time: 1000, amount: 300 },
      { time: 4000, amount: 0 },
    ];
    expect(drawPressure(steps, 600, 9000)).toBe('M0,100H1000V50H4000V100H9000');
  });

  it('stays at the bottom without any damage', () => {
    expect(drawPressure([], 1, 9000)).toBe('M0,100H9000');
  });
});

describe('joinBars', () => {
  it('adds up what happened in the same millisecond, and keeps the rest', () => {
    const bars = [
      { time: 1000, parts: { lost: 100, absorbed: 0 } },
      { time: 1000, parts: { lost: 50, absorbed: 30 } },
      { time: 1001, parts: { lost: 7, absorbed: 0 } },
    ];
    expect(joinBars(bars)).toEqual([
      { time: 1000, parts: { lost: 150, absorbed: 30 } },
      { time: 1001, parts: { lost: 7, absorbed: 0 } },
    ]);
    // The bars of the caller are still the same.
    expect(bars[0]?.parts).toEqual({ lost: 100, absorbed: 0 });
  });
});

describe('drawBars', () => {
  const BARS = [
    { time: 1000, parts: { lost: 50, absorbed: 25 } },
    { time: 2000, parts: { lost: 0, absorbed: 100 } },
  ];

  it('puts the parts on top of each other, each with its own path', () => {
    expect(drawBars(BARS, ['lost', 'absorbed'], 100)).toEqual([
      'M1000,100V50',
      'M1000,50V25M2000,100V0',
    ]);
  });

  it('measures the highest bar by all of its parts', () => {
    expect(findHighestBar(BARS)).toBe(100);
    expect(findHighestBar([])).toBe(0);
  });
});
