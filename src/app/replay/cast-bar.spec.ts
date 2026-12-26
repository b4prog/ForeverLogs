import { TestBed } from '@angular/core/testing';
import type { CastMoment } from '../combat-log/cast-track';
import { inventSpell } from '../combat-log/testing/invented-spell';
import { CastBar } from './cast-bar';

describe('CastBar', () => {
  async function render(cast?: CastMoment) {
    const fixture = TestBed.createComponent(CastBar);
    fixture.componentRef.setInput('cast', cast);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const bar = element.querySelector<HTMLElement>('.bar');
    const read = () => element.textContent.replace(/\s+/g, ' ').trim();
    const text = read();
    element.querySelector('.visually-hidden')?.remove();
    return {
      text,
      /** What everybody sees. The rest of the text is for those who do not see the bar. */
      visible: read(),
      icons: element.querySelectorAll('app-spell-icon').length,
      state: element.className,
      filling: bar?.style.backgroundSize,
      glow: bar?.style.opacity,
    };
  }

  it('is empty without a cast', async () => {
    expect(await render()).toEqual({ state: '', text: '', visible: '', icons: 0 });
  });

  it('fills up during a cast', async () => {
    const cast: CastMoment = {
      state: 'casting',
      spells: [inventSpell('Frostbolt')],
      age: 500,
      progress: 0.2,
    };
    expect(await render(cast)).toEqual({
      state: 'casting',
      text: 'casting Frostbolt',
      visible: 'Frostbolt',
      icons: 1,
      filling: '20% 100%',
      glow: '1',
    });
  });

  it('stays empty during a cast if nobody knows how long that takes', async () => {
    const { filling } = await render({
      state: 'casting',
      spells: [inventSpell('Shriek')],
      age: 500,
    });
    expect(filling).toBe('0% 100%');
  });

  it('tells that somebody channels a spell', async () => {
    const cast: CastMoment = {
      state: 'channeling',
      spells: [inventSpell('Drain Life')],
      age: 1,
      progress: 1,
    };
    const { text, filling } = await render(cast);
    expect([text, filling]).toEqual(['channeling Drain Life', '100% 100%']);
  });

  it('lights up for a second when somebody has cast a spell', async () => {
    const spells = [inventSpell('Bloodrage'), inventSpell('Execute')];
    const bars = [0, 250, 1000, 2500].map((age) => render({ state: 'finished', spells, age }));
    const { text, visible, icons } = await render({ state: 'finished', spells, age: 0 });
    expect(text).toBe('has cast Bloodrage, Execute');
    expect(visible).toBe('Bloodrage, Execute');
    expect(icons).toBe(2);
    expect((await Promise.all(bars)).map(({ glow }) => glow)).toEqual(['1', '0.75', '0', '0']);
  });

  it.each([
    ['unfinished', 'not finished'],
    ['interrupted', 'interrupted'],
  ] as const)('tells that a cast was %s', async (state, note) => {
    const { text, visible } = await render({ state, spells: [inventSpell('Heal')], age: 0 });
    expect(text).toBe(`began Heal ${note}`);
    expect(visible).toBe(`Heal ${note}`);
  });
});
