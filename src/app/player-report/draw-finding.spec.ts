import type { Check } from '../player-analysis/check';
import type { Finding, Loss, Moment } from '../player-analysis/finding';
import { drawFinding } from './draw-finding';

const ADVICE = { advice: 'Use it.' };
const FROSTBOLT = { name: 'Frostbolt', ids: [116] };
const SPELL = { id: 116, name: 'Frostbolt', school: 16 };
const USE: Check = { kind: 'use', ability: FROSTBOLT, cooldown: { seconds: 10 }, ...ADVICE };
const UPTIME: Check = { kind: 'uptime', aura: FROSTBOLT, on: 'enemy', ...ADVICE };

/** Draws a finding in a fight of 100 seconds, of which the first 80 count. */
function draw(check: Check, result: Partial<Finding>) {
  const time = [{ from: 0, to: 80_000 }];
  return drawFinding({ check, value: 0, time, ...result }, 100_000);
}

function moment(second: number, isGood = true): Moment {
  return { time: second * 1000, from: second * 1000, isGood, spell: SPELL };
}

/** Reads the whole fight, state after state. */
function readAll(timeline: ReturnType<typeof draw>): string[] {
  const texts: string[] = [];
  let second: number | undefined = 0;
  while (second !== undefined) {
    const { title, text }: { title?: string; text?: string } = timeline?.read(second) ?? {};
    texts.push([title, text].join(' '));
    second = timeline?.goOn(second, 1);
  }
  return texts;
}

describe('drawFinding', () => {
  it('shows when something was there, when it was missing, and what does not count', () => {
    const timeline = draw(UPTIME, { periods: [{ from: 10_000, to: 90_000 }] });
    expect(timeline?.summary).toBe('missing 0:00 to 0:10');
    expect(readAll(timeline)).toEqual([
      '0:00 to 0:10 missing',
      '0:10 to 1:20 active',
      '1:20 to 1:40 does not count',
    ]);
  });

  it('shows a cooldown until its end, also when no other use counts anymore', () => {
    const timeline = draw(USE, { periods: [{ from: 75_000, to: 90_000 }], moments: [moment(75)] });
    expect(readAll(timeline)).toEqual([
      '0:00 to 1:15 ready, but not used',
      '1:15 to 1:30 not ready again yet',
      '1:30 to 1:40 does not count',
    ]);
  });

  it('shows the uses with their cooldown', () => {
    const periods = [
      { from: 5000, to: 15_000 },
      { from: 15_000, to: 25_000 },
    ];
    const timeline = draw(USE, { periods, moments: [moment(5), moment(15)] });
    expect(timeline?.shapes.map(({ kind }) => kind)).toEqual(['shade', 'gap', 'line']);
    expect(timeline?.summary).toBe('ready, but not used 0:00 to 0:05, 0:25 to 1:20');
    expect(readAll(timeline).slice(0, 3)).toEqual([
      '0:00 to 0:05 ready, but not used',
      '0:05 to 0:15 not ready again yet',
      '0:15 to 0:25 not ready again yet',
    ]);
  });

  it('knows what is bad, and does not count it outside of the time that counts', () => {
    const periods = [{ from: 70_000, to: 100_000 }];
    const timeline = draw({ kind: 'dead', ...ADVICE }, { periods });
    expect(timeline?.summary).toBe('dead 1:10 to 1:20');
    expect(readAll(timeline)).toEqual([
      '0:00 to 1:10 alive',
      '1:10 to 1:20 dead',
      '1:20 to 1:40 does not count',
    ]);
  });

  describe('for a loss', () => {
    const CHANGE = { of: 'stance', auras: { name: 'Battle Stance', ids: [2457] } } as const;
    const LOSS: Check = { kind: 'loss', resource: 'rage', change: CHANGE, ...ADVICE };

    /** The times are in seconds. */
    function lose(from: number, to: number, amount: number, isChange = false): Loss {
      return { from: from * 1000, to: to * 1000, amount, isChange };
    }

    it('tells how much the player lost, and why', () => {
      const losses = [lose(10, 20, 34.6), lose(20, 20, 45, true), lose(50, 50, 3)];
      const timeline = draw(LOSS, { losses });
      expect(timeline?.summary).toBe(
        'full bar 0:10 to 0:20, 0:50 to 0:51; change of stance 0:20 to 0:21',
      );
      expect(readAll(timeline)).toEqual([
        '0:00 to 0:10 nothing lost',
        '0:10 to 0:20 full bar, about 35 rage lost',
        '0:20 to 0:21 change of stance, about 45 rage lost',
        '0:21 to 0:50 nothing lost',
        '0:50 to 0:51 full bar, about 3 rage lost',
        '0:51 to 1:20 nothing lost',
        '1:20 to 1:40 does not count',
      ]);
    });

    it('shows each loss, however short it was, also at the end of the fight', () => {
      const losses = [lose(10, 10, 5), lose(80, 80, 7), lose(100, 100, 8)];
      const timeline = draw(LOSS, { losses });
      expect(timeline?.shapes[1]?.path).toBe(
        'M10.000,100V60H11.000V100ZM80.000,100V60H81.000V100ZM99.000,100V60H100.000V100Z',
      );
      expect(readAll(timeline).at(-1)).toBe('1:39 to 1:40 full bar, about 8 rage lost');
    });

    it('puts together what is too close to each other to see it', () => {
      const losses = [
        ...[lose(5, 10, 9), lose(10, 10, 5), lose(10, 10, 45, true), lose(10.9, 13, 6)],
        ...[lose(13, 13, 20, true), lose(20, 30, 8), lose(24, 24, 60, true)],
        ...[lose(99.5, 99.5, 3), lose(100, 100, 4)],
      ];
      expect(readAll(draw(LOSS, { losses })).filter((text) => text.includes('about'))).toEqual([
        '0:05 to 0:10 full bar, about 9 rage lost',
        '0:10 to 0:13 full bar and change of stance, about 11 and 45 rage lost',
        '0:13 to 0:14 change of stance, about 20 rage lost',
        '0:20 to 0:30 full bar and change of stance, about 8 and 60 rage lost',
        '1:39 to 1:40 full bar, about 7 rage lost',
      ]);
    });

    it('shows that nothing got lost, but only if the site rates it', () => {
      expect(draw(LOSS, { losses: [] })?.summary).toBe('nothing lost 0:00 to 1:20');
      expect(draw({ ...LOSS, isInfo: true }, { losses: [] })).toBeUndefined();
      const info = draw({ ...LOSS, isInfo: true }, { losses: [lose(10, 20, 5)] });
      expect(info?.summary).toBe('full bar 0:10 to 0:20');
      expect(info?.shapes[0]?.path).toBe('');
    });
  });

  it('calls nothing bad that the site does not rate', () => {
    const periods = [{ from: 10_000, to: 20_000 }];
    const timeline = draw({ ...UPTIME, isInfo: true }, { periods });
    expect(timeline?.summary).toBe('active 0:10 to 0:20');
    expect(timeline?.shapes.find(({ kind }) => kind === 'gap')?.path).toBe('');
    expect(draw({ ...UPTIME, isInfo: true }, { periods: [] })).toBeUndefined();
  });

  it.each<[Check, string]>([
    [{ kind: 'proc', aura: FROSTBOLT, usedBy: FROSTBOLT, ...ADVICE }, '0:05 used, 0:15 lost'],
    [{ kind: 'timing', ability: FROSTBOLT, when: [], ...ADVICE }, '0:05, 0:15 at the wrong moment'],
    [
      { kind: 'renewal', aura: FROSTBOLT, duration: { seconds: 18 }, rest: 3, ...ADVICE },
      '0:05, 0:15 too early',
    ],
    [{ kind: 'stoppedCasts', ...ADVICE }, '0:05 finished, 0:15 stopped'],
    [{ kind: 'comboPoints', ...ADVICE }, '0:05, 0:15 lost'],
    [{ kind: 'avoidable', ...ADVICE }, '0:05, 0:15'],
    [{ kind: 'potions', ...ADVICE }, '0:05, 0:15'],
  ])('tells for $kind which moments were not good', (check, summary) => {
    const moments = [moment(5), moment(15, false)];
    const timeline = draw(check, { moments });
    expect(timeline?.summary).toBe(summary);
    expect(timeline?.read(5)).toMatchObject({ title: '0:05', spellId: 116 });
  });

  it('draws nothing without any time or any moment', () => {
    expect(draw({ kind: 'food', ...ADVICE }, {})).toBeUndefined();
    expect(draw({ kind: 'potions', ...ADVICE }, { moments: [] })).toBeUndefined();
  });
});
