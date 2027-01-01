import { findTankBusters } from './find-tank-busters';

describe('findTankBusters', () => {
  it('has those of all mechanics', () => {
    const mechanics = [
      { name: 'Slam', hits: [901, 902], tankBusters: [902] },
      { name: 'Blizzard', hits: [903] },
      { name: 'Bite', hits: [904], tankBusters: [904] },
    ];
    expect([...findTankBusters({ name: 'Frost Warden', mechanics })]).toEqual([902, 904]);
  });

  it('has none for a boss that the site does not know', () => {
    expect(findTankBusters().size).toBe(0);
  });
});
