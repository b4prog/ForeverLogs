import { TestBed } from '@angular/core/testing';
import { FilterSelect } from './filter-select';

describe('FilterSelect', () => {
  async function render(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(FilterSelect);
    const options = ['Slam', 'Bite'].map((name) => ({ id: name.toLowerCase(), name }));
    for (const [name, value] of Object.entries({ label: 'Ability', options, ...inputs })) {
      fixture.componentRef.setInput(name, value);
    }
    const chosen: (string | undefined)[] = [];
    fixture.componentInstance.chosen.subscribe((id) => chosen.push(id));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const select = element.querySelector('select');
    return {
      chosen,
      select,
      label: element.querySelector('label span'),
      choose: (value: string) => {
        if (select) {
          select.value = value;
          select.dispatchEvent(new Event('change'));
        }
      },
    };
  }

  it('offers the usual option first, which stands for no choice', async () => {
    const { select, choose, chosen } = await render({ usual: 'All abilities', selected: 'bite' });
    expect([...(select?.options ?? [])].map(({ text }) => text.trim())).toEqual([
      ...['All abilities', 'Slam', 'Bite'],
    ]);
    expect(select?.value).toBe('bite');
    choose('slam');
    choose('');
    expect(chosen).toEqual(['slam', undefined]);
  });

  it('keeps its label for screen readers if the options explain themselves', async () => {
    const { label, select } = await render({ isPlain: true });
    expect(label?.classList).toContain('visually-hidden');
    expect(select?.labels[0]?.textContent).toContain('Ability');
    TestBed.resetTestingModule();
    expect((await render()).label?.classList).not.toContain('visually-hidden');
  });
});
