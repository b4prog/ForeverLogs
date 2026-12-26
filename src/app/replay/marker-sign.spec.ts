import { TestBed } from '@angular/core/testing';
import { MarkerSign } from './marker-sign';

describe('MarkerSign', () => {
  async function draw(marker: number) {
    const fixture = TestBed.createComponent(MarkerSign);
    fixture.componentRef.setInput('marker', marker);
    await fixture.whenStable();
    const sign = fixture.nativeElement as HTMLElement;
    return {
      path: sign.querySelector('path')?.getAttribute('d'),
      color: sign.querySelector('svg')?.style.color,
    };
  }

  it('has a drawing of its own for each marker of the game, in the order of their numbers', async () => {
    const signs = await Promise.all(Array.from({ length: 8 }, (_, marker) => draw(marker)));
    const paths = signs.map(({ path }) => path);
    expect(new Set(paths).size).toBe(8);
    expect(paths).not.toContain(null);
    expect(signs.map(({ color }) => color)).toEqual([
      'var(--shaman)', // the blue square
      'var(--gain)', // the green triangle
      'var(--warlock)', // the purple diamond
      'var(--loss)', // the red cross
      'var(--rogue)', // the yellow star
      'var(--druid)', // the orange circle
      'var(--priest)', // the silver moon
      'var(--text)', // the skull
    ]);
  });

  it('has no drawing for a marker that the site does not know', async () => {
    expect((await draw(8)).path).toBeNull();
  });
});
