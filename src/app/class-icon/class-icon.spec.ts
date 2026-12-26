import { TestBed } from '@angular/core/testing';
import type { PlayerClass } from '../combat-log/fight';
import { ClassIcon } from './class-icon';

describe('ClassIcon', () => {
  const CLASSES: readonly PlayerClass[] = [
    'Druid',
    'Hunter',
    'Mage',
    'Paladin',
    'Priest',
    'Rogue',
    'Shaman',
    'Warlock',
    'Warrior',
  ];

  async function render(playerClass: PlayerClass) {
    const fixture = TestBed.createComponent(ClassIcon);
    fixture.componentRef.setInput('playerClass', playerClass);
    await fixture.whenStable();
    const icon = fixture.nativeElement as HTMLElement;
    const paths = [...icon.querySelectorAll('path')].map((path) => path.getAttribute('d') ?? '');
    return { icon, drawing: paths.join('') };
  }

  it('has another drawing for each class, so that the color is not all that tells them apart', async () => {
    const icons = await Promise.all(CLASSES.map(render));
    const drawings = new Set(icons.map(({ drawing }) => drawing));
    expect(drawings.size).toBe(CLASSES.length);
    expect(drawings).not.toContain('');
  });

  it('has the color of the class', async () => {
    const { icon } = await render('Mage');
    expect(icon.style.background).toBe('var(--mage)');
  });

  it('leaves the name to the text next to it, and loads nothing', async () => {
    const { icon } = await render('Priest');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.querySelector('img')).toBeNull();
  });
});
