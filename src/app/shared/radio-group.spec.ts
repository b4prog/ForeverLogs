import { TestBed } from '@angular/core/testing';
import { RadioGroup } from './radio-group';

describe('RadioGroup', () => {
  it('marks what is chosen, and lets the visitor choose something else', async () => {
    const fixture = TestBed.createComponent(RadioGroup<number>);
    const options = [0.5, 1, 2].map((value) => ({ value, name: `${value.toString()}×` }));
    Object.entries({ label: 'Speed', options, chosen: 1 }).forEach(([name, value]) => {
      fixture.componentRef.setInput(name, value);
    });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const radios = [...element.querySelectorAll('input')];
    const list = () =>
      radios.map(({ labels, checked }) => [labels?.[0]?.textContent.trim(), checked]);
    expect(element.querySelector('legend')?.textContent).toBe('Speed');
    expect(new Set(radios.map(({ name }) => name))).toEqual(new Set(['Speed']));
    expect(list()).toEqual([
      ['0.5×', false],
      ['1×', true],
      ['2×', false],
    ]);
    radios[2]?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.chosen()).toBe(2);
    expect(list().map(([, isChecked]) => isChecked)).toEqual([false, false, true]);
  });
});
