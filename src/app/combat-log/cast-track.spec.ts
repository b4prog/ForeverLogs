import { type CastPhase, type CastState, findCastMoment } from './cast-track';
import { inventSpell } from './testing/invented-spell';

describe('findCastMoment', () => {
  function phase(
    state: CastState,
    from: number,
    to: number,
    changes: Partial<CastPhase> = {},
  ): CastPhase {
    return { from, to, state, spells: [inventSpell('Frostbolt')], since: from, ...changes };
  }

  it('knows what a unit does at a time, and that it does nothing between two phases', () => {
    const phases = [
      phase('casting', 1000, 3000),
      phase('finished', 3000, 6000),
      phase('unfinished', 8000, 9000),
    ];
    const times = [999, 1000, 2999, 3000, 5999, 6000, 7999, 8000, 8999, 9000];
    expect(times.map((time) => findCastMoment(phases, time)?.state)).toEqual([
      ...[undefined, 'casting', 'casting', 'finished', 'finished'],
      ...[undefined, undefined, 'unfinished', 'unfinished', undefined],
    ]);
    expect(findCastMoment([], 1000)).toBeUndefined();
  });

  it('has the names of the spells, and how long ago that was', () => {
    // As after a channel, whose spell was cast before the phase.
    const phases = [
      phase('finished', 3000, 6000, {
        since: 2000,
        spells: [inventSpell('Bloodrage'), inventSpell('Execute')],
      }),
    ];
    expect(findCastMoment(phases, 3500)).toEqual({
      state: 'finished',
      spells: [inventSpell('Bloodrage'), inventSpell('Execute')],
      age: 1500,
    });
  });

  it('has the target of the spell', () => {
    const target = { guid: 'Player-1', name: 'Ilvara', flags: 0, raidFlags: 0 };
    expect(findCastMoment([phase('casting', 0, 1000, { target })], 500)?.target).toBe(target);
  });

  it('measures the part of a cast that is over', () => {
    const phases = [phase('casting', 1000, 3000, { castTime: 2000 })];
    const times = [1000, 1500, 2999];
    expect(times.map((time) => findCastMoment(phases, time)?.progress)).toEqual([0, 0.25, 0.9995]);
  });

  it('never has more than a whole cast, although somebody else needed less time for it', () => {
    const phases = [phase('casting', 1000, 3000, { castTime: 1000 })];
    expect(findCastMoment(phases, 2500)?.progress).toBe(1);
  });

  it('does not measure a cast if the log does not tell how long it takes', () => {
    const phases = [phase('casting', 1000, 3000)];
    expect(findCastMoment(phases, 2000)).toMatchObject({ state: 'casting', progress: undefined });
  });

  it('measures the part of a channel that is left', () => {
    const phases = [phase('channeling', 1000, 5000)];
    const times = [1000, 2000, 4000];
    expect(times.map((time) => findCastMoment(phases, time)?.progress)).toEqual([1, 0.75, 0.25]);
  });
});
