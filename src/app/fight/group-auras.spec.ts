import type { Player } from '../combat-log/fight';
import type { AuraSpan } from '../combat-log/find-auras';
import type { Unit } from '../combat-log/log-event';
import { BOSS, IMP, MAGE, OTHER_BOSS, WARLOCK, WOLF } from '../combat-log/testing/invented-log';
import type { Period } from './chart-scale';
import { addUpAuras, countAuras, groupAuras } from './group-auras';
import type { Grouping } from './group-hits';

const DURATION = 100_000;

const PLAYERS = new Map<string, Player>([
  [MAGE, { guid: MAGE, name: 'Ilvara-Dawnwhisper-Normal-EU', playerClass: 'Mage' }],
  [WARLOCK, { guid: WARLOCK, name: 'Morthan-Duskweaver-Normal-EU', playerClass: 'Warlock' }],
]);

const mage = unit(MAGE, 'Ilvara-Dawnwhisper-Normal-EU');
const warlock = unit(WARLOCK, 'Morthan-Duskweaver-Normal-EU');
const [boss, otherBoss] = [unit(BOSS, 'Frost Warden'), unit(OTHER_BOSS, 'Ice Queen')];

function unit(guid: string, name: string): Unit {
  return { guid, name, flags: 0, raidFlags: 0 };
}

/** A buff that the mage has from one second to another. */
function buff(from: number, to: number, changes: Partial<AuraSpan> = {}): AuraSpan {
  return {
    type: 'BUFF',
    spell: { id: 1459, name: 'Arcane Intellect', school: 64 },
    target: mage,
    source: mage,
    isOnEnemy: false,
    player: MAGE,
    from: from * 1000,
    to: to * 1000,
    start: { index: 0, evidence: 'observed' },
    end: { index: 1, evidence: 'observed' },
    renewals: [],
    stacks: stack([from, 1]),
    ...changes,
  };
}

function named(name: string): Pick<AuraSpan, 'spell'> {
  return { spell: { id: 1, name, school: 1 } };
}

/** The number of stacks from each second on. */
function stack(...steps: [number, number][]): AuraSpan['stacks'] {
  return steps.map(([second, count], index) => ({ time: second * 1000, index, count }));
}

/** Tells the start, the end and the number of each period, in seconds. */
function inSeconds(periods: readonly Period[]) {
  return periods.map(({ from, to, count }) => [from / 1000, to / 1000, count]);
}

describe('groupAuras', () => {
  /** Names each group, with what else tells it apart, and the number of its auras. */
  function group(grouping: Grouping, ...spans: AuraSpan[]) {
    return groupAuras(spans, grouping, PLAYERS, DURATION).map(({ name, detail, spans }) => [
      detail ? `${name} (${detail})` : name,
      spans.length,
    ]);
  }

  it('puts the auras with the same name together, but not those of a pet', () => {
    const wolf = unit(WOLF, 'Greyfang');
    const spans = [
      buff(0, 10, named('Renew')),
      buff(0, 10, { target: warlock, player: WARLOCK }),
      buff(20, 30, { spell: { id: 23028, name: 'Arcane Intellect', school: 64 } }),
      buff(0, 10, { target: wolf, pet: wolf }),
    ];
    expect(group('ability', ...spans)).toEqual([
      ['Arcane Intellect', 2],
      ['Arcane Intellect (Greyfang)', 1],
      ['Renew', 1],
    ]);
  });

  it('groups them by who had them and by who cast them', () => {
    const spans = [
      buff(0, 10, { target: warlock, player: WARLOCK }),
      buff(0, 10),
      buff(0, 10, { source: undefined }),
    ];
    const names = ['Ilvara Dawnwhisper (Mage)', 'Morthan Duskweaver (Warlock)', 'Unknown'];
    expect(group('player', ...spans)).toEqual([
      [names[0], 2],
      [names[1], 1],
    ]);
    expect(group('source', ...spans)).toEqual([
      [names[0], 2],
      [names[2], 1],
    ]);
    expect(group('target', ...spans)).toEqual([
      [names[0], 2],
      [names[1], 1],
    ]);
  });

  it('gives a player what their pet had, and what it cast on an enemy', () => {
    const wolf = unit(WOLF, 'Greyfang');
    const spans = [
      buff(0, 10, { target: wolf, pet: wolf }),
      buff(0, 10, { isOnEnemy: true, target: boss, source: wolf, pet: wolf }),
    ];
    expect(group('player', ...spans)).toEqual([['Ilvara Dawnwhisper (Mage)', 2]]);
  });

  it('names a creature where there is no player', () => {
    const friend = unit(IMP, 'Helpful Spirit');
    const onFriend = { target: friend, pet: friend, player: undefined };
    const onEnemy = { isOnEnemy: true, target: boss };
    const spans = [
      buff(0, 10, onFriend),
      buff(0, 10, { ...onEnemy, source: otherBoss, player: undefined }),
      buff(0, 10, { ...onEnemy, source: undefined, player: undefined }),
      buff(0, 10, onEnemy),
    ];
    expect(group('player', ...spans)).toEqual([
      ['Helpful Spirit', 1],
      ['Ice Queen', 1],
      ['Ilvara Dawnwhisper (Mage)', 1],
      ['Unknown', 1],
    ]);
    expect(group('ability', ...spans)).toEqual([
      ['Arcane Intellect (Helpful Spirit)', 1],
      ['Arcane Intellect', 3],
    ]);
  });
});

describe('countAuras', () => {
  it('tells how many there are at each time', () => {
    const { unit: counted, periods } = countAuras(
      [buff(10, 40), buff(20, 60, named('Renew')), buff(80, 100)],
      DURATION,
    );
    expect(counted).toBe('active');
    expect(inSeconds(periods)).toEqual([
      [0, 10, 0],
      [10, 20, 1],
      [20, 40, 2],
      [40, 60, 1],
      [60, 80, 0],
      [80, 100, 1],
    ]);
  });

  it('does not cut a period where one ends and another one starts', () => {
    expect(inSeconds(countAuras([buff(0, 50), buff(50, 100)], DURATION).periods)).toEqual([
      [0, 100, 1],
    ]);
  });

  it('has a single period if there are none', () => {
    expect(countAuras([], DURATION)).toEqual({
      unit: 'active',
      periods: [{ from: 0, to: DURATION, count: 0 }],
    });
  });

  it('ignores one that ends as soon as it starts', () => {
    expect(inSeconds(countAuras([buff(30, 30)], DURATION).periods)).toEqual([[0, 100, 0]]);
  });

  it('adds up the stacks of a single aura', () => {
    const spans = [
      buff(10, 50, { stacks: stack([10, 1], [20, 2], [30, 3]) }),
      buff(40, 60, { target: warlock, player: WARLOCK }),
    ];
    const { unit: counted, periods } = countAuras(spans, DURATION);
    expect(counted).toBe('stacks');
    expect(inSeconds(periods)).toEqual([
      [0, 10, 0],
      [10, 20, 1],
      [20, 30, 2],
      [30, 40, 3],
      [40, 50, 4],
      [50, 60, 1],
      [60, 100, 0],
    ]);
  });

  it('does not add the stacks of different auras', () => {
    const spans = [
      buff(0, 100, { stacks: stack([0, 5]) }),
      buff(0, 100, { ...named('Renew'), stacks: stack([0, 3]) }),
    ];
    expect(countAuras(spans, DURATION)).toEqual({
      unit: 'active',
      periods: [{ from: 0, to: DURATION, count: 2 }],
    });
  });
});

describe('addUpAuras', () => {
  /** Adds up auras that are all the same one, from one second to another. */
  function addUp(from: number, to: number, ...spans: AuraSpan[]) {
    const [group] = groupAuras(spans, 'ability', PLAYERS, DURATION);
    if (!group) {
      throw new Error('There is no group');
    }
    return addUpAuras(group, { from, to }, DURATION);
  }

  const onWarlock = { target: warlock, player: WARLOCK };

  it('counts the time in which at least one was active', () => {
    expect(addUp(0, 100, buff(10, 40), buff(20, 60, onWarlock), buff(80, 100))).toEqual({
      uptime: expect.closeTo(0.7) as unknown,
      count: 3,
      targets: 2,
      averageStacks: 0,
      mostStacks: 0,
    });
  });

  it('only has what a part of the fight has', () => {
    const spans = [
      buff(0, 25, { renewals: [5000, 20_000] }),
      buff(30, 90, { ...onWarlock, renewals: [35_000, 70_000] }),
    ];
    expect(addUp(20, 70, ...spans)).toMatchObject({
      uptime: expect.closeTo(0.9) as unknown,
      // Both, and one renewal of each. The end is not in the part, but its start is.
      count: 4,
      targets: 2,
    });
    expect(addUp(50, 60, ...spans)).toMatchObject({ uptime: 1, count: 1, targets: 1 });
  });

  it('leaves out what ends when the part starts, and what starts when it ends', () => {
    expect(addUp(20, 50, buff(0, 20), buff(50, 80, onWarlock))).toMatchObject({
      uptime: 0,
      count: 0,
      targets: 0,
    });
  });

  it('counts an aura without a duration, even at the very end of the fight', () => {
    expect(addUp(20, 100, buff(20, 20), buff(100, 100))).toMatchObject({ uptime: 0, count: 2 });
  });

  it('tells how many stacks there were while the aura was active', () => {
    const spans = [
      buff(0, 40, { stacks: stack([0, 1], [10, 3], [30, 5]) }),
      buff(60, 80, { stacks: stack([60, 2]) }),
    ];
    // 10 s with 1, 20 s with 3, 10 s with 5 and 20 s with 2.
    expect(addUp(0, 100, ...spans)).toMatchObject({
      averageStacks: expect.closeTo(160 / 60) as unknown,
      mostStacks: 5,
    });
    expect(addUp(5, 25, ...spans)).toMatchObject({
      averageStacks: expect.closeTo(2.5) as unknown,
      mostStacks: 3,
    });
    expect(addUp(65, 70, ...spans)).toMatchObject({ averageStacks: 2, mostStacks: 2 });
    // The 5 stacks are gone when this part starts.
    const falling = buff(0, 40, { stacks: stack([0, 5], [30, 2]) });
    expect(addUp(30, 40, falling)).toMatchObject({ averageStacks: 2, mostStacks: 2 });
  });

  it('has the stacks of each unit that has the aura, not those of all of them', () => {
    const three = { stacks: stack([0, 3]) };
    expect(addUp(0, 100, buff(0, 50, three), buff(0, 50, { ...onWarlock, ...three }))).toEqual({
      uptime: 0.5,
      count: 2,
      targets: 2,
      averageStacks: 3,
      mostStacks: 3,
    });
  });
});
