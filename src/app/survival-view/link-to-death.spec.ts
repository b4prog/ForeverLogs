import { MAGE } from '../combat-log/testing/invented-log';
import type { Death } from '../combat-log/find-deaths';
import { linkToDeath } from './link-to-death';

describe('linkToDeath', () => {
  const DEATH = {
    ...{ player: MAGE, time: 30_000, index: 41 },
    killingBlow: { kind: 'damage', index: 40 },
  } as Death;

  it('opens the seconds around the death, with the hit that killed', () => {
    expect(linkToDeath(DEATH, '2', 60_000)).toEqual({
      ...{ show: 'survivability', player: MAGE, death: '2', hit: 40, by: null },
      ...{ from: 20, to: 33 },
    });
  });

  it('opens no hit if the log does not know which one killed', () => {
    const killingBlow = { ...DEATH.killingBlow, kind: 'unknown' as const };
    expect(linkToDeath({ ...DEATH, killingBlow }, '0', 60_000)).toMatchObject({ hit: null });
  });
});
