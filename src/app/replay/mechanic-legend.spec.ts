import { TestBed } from '@angular/core/testing';
import { MechanicLegend } from './mechanic-legend';
import type { MechanicSign } from './mechanic-replay';

describe('MechanicLegend', () => {
  async function render(...signs: MechanicSign[]) {
    const fixture = TestBed.createComponent(MechanicLegend);
    fixture.componentRef.setInput('signs', new Set(signs));
    await fixture.whenStable();
    const legend = fixture.nativeElement as HTMLElement;
    return [...legend.querySelectorAll('li')].map((item) => {
      const has = (selector: string) => item.querySelector(selector) !== null;
      return {
        text: item.textContent.trim(),
        signs: ['.areas g', '.hatching', 'line', '.carried', '.hit', 'app-unit-sign'].filter(has),
      };
    });
  }

  it('explains each sign with an example', async () => {
    expect(await render('hit', 'link', 'carried', 'comingArea', 'area')).toEqual([
      { text: 'Hurts whoever stands in it', signs: ['.areas g', '.hatching'] },
      { text: 'Will hurt in a moment', signs: ['.areas g'] },
      { text: 'Carries something', signs: ['.carried', 'app-unit-sign'] },
      { text: 'Linked to an enemy', signs: ['line', 'app-unit-sign'] },
      { text: 'Is hit', signs: ['.hit', 'app-unit-sign'] },
    ]);
  });

  it('explains only the signs that the fight has', async () => {
    const legend = await render('hit');
    expect(legend.map(({ text }) => text)).toEqual(['Is hit']);
  });
});
