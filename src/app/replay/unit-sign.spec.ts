import { TestBed } from '@angular/core/testing';
import { UnitSign } from './unit-sign';

describe('UnitSign', () => {
  async function render(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(UnitSign);
    Object.entries({ color: 'var(--mage)', ...inputs }).forEach(([name, value]) => {
      fixture.componentRef.setInput(name, value);
    });
    await fixture.whenStable();
    const sign = fixture.nativeElement as HTMLElement;
    const shapes = [...sign.querySelectorAll('path')].map((path) => path.getAttribute('d'));
    return {
      shapes: new Set(shapes),
      color: sign.querySelector('svg')?.style.color,
      empty: sign.querySelector<SVGElement>('.filling')?.style.getPropertyValue('--empty'),
      /** Of the outline and of the filling, which have to turn together. */
      turns: ['g', '.filling path'].map((selector) =>
        sign.querySelector<SVGElement>(selector)?.style.getPropertyValue('rotate'),
      ),
    };
  }

  it('has one shape for players, one for creatures and one for the dead', async () => {
    const signs = await Promise.all([
      render({}),
      render({ isCreature: true }),
      render({ isCreature: true, isDead: true }),
    ]);
    expect(signs.map(({ shapes }) => shapes.size)).toEqual([1, 1, 1]);
    expect(new Set(signs.flatMap(({ shapes }) => [...shapes])).size).toBe(3);
    expect((await render({ isDead: true })).shapes).toEqual(signs[2].shapes);
  });

  it('gets empty as the health goes down', async () => {
    expect(await render({ health: 1 })).toMatchObject({ color: 'var(--mage)', empty: '0%' });
    expect(await render({ health: 0.25 })).toMatchObject({ empty: '75%' });
  });

  it('is not empty for the dead', async () => {
    expect(await render({ health: 0, isDead: true })).toMatchObject({ empty: '0%' });
  });

  it('shows where a creature looks, with the north at the top and the west at the left', async () => {
    const { turns } = await render({ isCreature: true, facing: 1.571 });
    expect(turns).toEqual(['-1.57rad', '-1.57rad']);
  });

  it.each([
    ['player', { facing: 1.571 }],
    ['dead creature', { isCreature: true, facing: 1.571, isDead: true }],
  ])('does not turn the sign of a %s, which has no front', async (_, inputs) => {
    expect((await render(inputs)).turns).toEqual(['', '']);
  });
});
