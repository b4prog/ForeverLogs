import {
  BOSS,
  cast,
  death,
  hit,
  MAGE,
  unit,
  WARLOCK,
  WIPE,
} from '../combat-log/testing/invented-log';
import { KNOWN_BOSSES } from '../mechanics/known-bosses';
import type { Check } from './check';
import { after, inSeconds, inventRaid, runCheck } from './testing/invented-raid';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
const ICE_RAIN = '901,"Ice Rain",16';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('checkDead', () => {
  const DEAD: Check = { kind: 'dead', advice: 'Stay alive.' };

  it('finds when the player was dead, until somebody helped', () => {
    const events = [
      after(12, death(mage)),
      after(24, cast(mage)),
      after(45, death(mage)),
      after(50, cast(warlock)),
    ];
    const finding = runCheck(DEAD, inventRaid(events));
    expect(finding).toMatchObject({ value: 0.45, done: 2, possible: 2, rating: 'poor' });
    expect(inSeconds(finding?.periods)).toEqual([
      [12, 24],
      [45, 60],
    ]);
  });

  it('is good if the player stayed alive', () => {
    const finding = runCheck(DEAD, inventRaid([after(1, cast(mage))]));
    expect(finding).toMatchObject({ value: 0, done: 0, possible: 0, rating: 'good' });
    expect(inSeconds(finding?.time)).toEqual([[0, 60]]);
  });

  it('does not blame anybody for a death after the raid fell apart', () => {
    const events = [after(1, cast(mage)), after(40, death(warlock)), after(45, death(mage))];
    const finding = runCheck(DEAD, inventRaid(events, { end: WIPE }));
    expect(finding).toMatchObject({ value: 0, done: 0, possible: 1, rating: 'good' });
    expect(inSeconds(finding?.time)).toEqual([[0, 40]]);
  });
});

describe('checkAvoidable', () => {
  const AVOIDABLE: Check = { kind: 'avoidable', advice: 'Move.' };

  /** Lets the site know two mechanics of the invented boss. Only the first one is avoidable. */
  function knowIceRain() {
    const mechanics = [
      { name: 'Ice Rain', hits: [901], avoidableBy: 'all' },
      { name: 'Ice Nova', hits: [902] },
    ] as const;
    vi.spyOn(KNOWN_BOSSES, 'get').mockReturnValue({ name: 'Frost Warden', mechanics });
  }

  function rain(second: number, target: string, amount: number): string {
    return after(second, hit(boss, target, {}, { spell: ICE_RAIN, amount }));
  }

  it('compares what hit the player with the average of the raid', () => {
    knowIceRain();
    const miss = `SPELL_MISSED,${boss},${mage},${ICE_RAIN},RESIST,nil,120,ST`;
    const events = [
      rain(10, mage, 300),
      after(20, miss),
      rain(30, mage, 200),
      rain(35, warlock, 90),
      after(40, hit(boss, mage, {}, { spell: '902,"Ice Nova",16' })),
    ];
    const finding = runCheck(AVOIDABLE, inventRaid(events));
    expect(finding).toMatchObject({ value: 1.5, done: 3, damage: 500, average: 2, rating: 'fair' });
    expect(finding?.moments?.map(({ time, spell }) => [time / 1000, spell?.name])).toEqual([
      [10, 'Ice Rain'],
      [20, 'Ice Rain'],
      [30, 'Ice Rain'],
    ]);
  });

  it('is good if nothing of it hit anybody', () => {
    knowIceRain();
    const finding = runCheck(AVOIDABLE, inventRaid([after(1, cast(mage))]));
    expect(finding).toMatchObject({ value: 0, done: 0, damage: 0, average: 0, rating: 'good' });
  });

  it('has nothing to tell about a boss whose mechanics the site does not know', () => {
    expect(runCheck(AVOIDABLE, inventRaid([rain(10, mage, 300)]))).toBeUndefined();
  });
});
