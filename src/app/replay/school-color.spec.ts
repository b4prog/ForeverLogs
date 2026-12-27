import { schoolColor } from './school-color';

describe('schoolColor', () => {
  it.each([
    [1, 'physical'],
    [2, 'holy'],
    [4, 'fire'],
    [8, 'nature'],
    [16, 'frost'],
    [32, 'shadow'],
    [64, 'arcane'],
  ])('has a color for the school %d', (school, name) => {
    expect(schoolColor(school)).toBe(`var(--${name})`);
  });

  it('takes the first one of several schools', () => {
    expect(schoolColor(16 + 32)).toBe('var(--frost)');
    expect(schoolColor(4 + 8 + 64)).toBe('var(--fire)');
  });

  it('has the color of a melee hit for what has no school', () => {
    expect(schoolColor()).toBe('var(--physical)');
    expect(schoolColor(0)).toBe('var(--physical)');
  });
});
