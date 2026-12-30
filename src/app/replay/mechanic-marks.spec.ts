import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { SpellIcon } from '../spell-icon/spell-icon';
import { MechanicMarks } from './mechanic-marks';
import type { AreaMark, CarriedMark, HitMark, ShownMechanics } from './mechanic-replay';

describe('MechanicMarks', () => {
  /** A part of the ground from 0 to 50 yards in the north, and from 0 to 100 in the west. */
  const BOX = { x: -100, y: -50, width: 100, height: 50 };
  const MARK = { id: '1', color: 'var(--frost)', now: { x: 25, y: 50, isGuess: false } };
  const AREA: AreaMark = {
    ...MARK,
    shape: { outline: 'M0 0L5 5', hatching: 'M1 1L2 2' },
    transform: 'translate(-50.00 -25.00)',
    isActive: true,
    isHelpful: false,
  };
  const CARRIED: CarriedMark = { ...MARK, player: 'Mage', spellId: 7, stacks: 1, position: 0 };
  const HIT: HitMark = MARK;

  async function render(shown: Partial<ShownMechanics>, chosen?: string) {
    const fixture = TestBed.createComponent(MechanicMarks);
    const all: ShownMechanics = { areas: [], links: [], carried: [], hits: [], ...shown };
    Object.entries({ box: BOX, shown: all, chosen }).forEach(([name, value]) => {
      fixture.componentRef.setInput(name, value);
    });
    await fixture.whenStable();
    const marks = fixture.nativeElement as HTMLElement;
    const list = (selector: string) => [
      ...marks.querySelectorAll<HTMLElement | SVGElement>(selector),
    ];
    const read = (selector: string, names: string[]) =>
      list(selector).map(({ style }) => names.map((name) => style.getPropertyValue(name)));
    return {
      isHidden: marks.getAttribute('aria-hidden'),
      viewBox: list('.areas')[0]?.getAttribute('viewBox'),
      areas: list('.areas g').map((area) => [
        area.getAttribute('transform'),
        area.style.color,
        area.classList.contains('guess'),
      ]),
      /** The lines of each area, with their class. */
      paths: list('.areas g').map((area) =>
        [...area.querySelectorAll('path')].map((path) => [
          path.getAttribute('d'),
          path.getAttribute('class') ?? '',
        ]),
      ),
      /** From where to where each line goes. */
      links: list('line').map((line) => [
        ...['x1', 'y1', 'x2', 'y2'].map((name) => line.getAttribute(name)),
        line.style.color,
        line.classList.contains('guess'),
      ]),
      /** What lies on the ground. */
      icons: read('app-spell-icon.mark', ['--left', '--top', '--color']),
      hits: read('.hit', ['--left', '--top', 'color']),
      rings: read('.carried', ['--left', '--top', '--color', '--position']),
      stacks: list('.carried').map(({ textContent }) => textContent.trim()),
      classes: list('.mark').map((mark) => mark.getAttribute('class')),
      spells: fixture.debugElement
        .queryAll(By.directive(SpellIcon))
        .map(({ componentInstance }) => (componentInstance as SpellIcon).spellId()),
    };
  }

  it('fills an area that hurts, and only has the outline of one that will', async () => {
    const other = { ...AREA, id: '2', color: 'var(--fire)', transform: 'translate(0 0)' };
    const { viewBox, areas, paths, icons, isHidden } = await render({
      areas: [AREA, { ...other, isActive: false, now: { ...AREA.now, isGuess: true } }],
    });
    expect(viewBox).toBe('-100 -50 100 50');
    expect(areas).toEqual([
      ['translate(-50.00 -25.00)', 'var(--frost)', false],
      ['translate(0 0)', 'var(--fire)', true],
    ]);
    expect(paths).toEqual([
      [
        ['M0 0L5 5', 'active'],
        ['M1 1L2 2', 'hatching'],
      ],
      [['M0 0L5 5', '']],
    ]);
    expect(icons).toEqual([]);
    expect(isHidden).toBe('true');
  });

  it('makes the signs stronger that tell what helps from what hurts', async () => {
    const { paths } = await render({ areas: [{ ...AREA, isHelpful: true }] });
    expect(paths).toEqual([
      [
        ['M0 0L5 5', 'active'],
        ['M1 1L2 2', 'hatching helpful'],
      ],
    ]);
  });

  it('has the icon of what lies on the ground, unless its middle is outside of the drawing', async () => {
    const outside = { ...AREA, id: '2', now: { x: 51, y: 50, isGuess: false } };
    const { areas, icons, spells } = await render({
      areas: [
        { ...AREA, spellId: 7 },
        { ...outside, spellId: 8 },
      ],
    });
    expect(areas).toHaveLength(2);
    expect(icons).toEqual([['50', '50', 'var(--frost)']]);
    expect(spells).toEqual([7]);
  });

  it('has a line from the enemy to the player who is linked with it', async () => {
    const start = { x: 10, y: 20, isGuess: false };
    const link = { ...MARK, start };
    const { links } = await render({
      links: [
        link,
        { ...link, id: '2', color: 'var(--fire)', start: { ...start, isGuess: true } },
        { ...link, id: '3', now: { x: 0, y: 0, isGuess: true } },
      ],
    });
    expect(links).toEqual([
      ['-20', '-10', '-50', '-25', 'var(--frost)', false],
      ['-20', '-10', '-50', '-25', 'var(--fire)', true],
      ['-20', '-10', '0', '0', 'var(--frost)', true],
    ]);
  });

  it('has rays around the players whom something just hit', async () => {
    const { hits, classes } = await render({
      hits: [
        HIT,
        { id: '2', color: 'var(--fire)', now: { x: 50, y: 100, isGuess: true } },
        { ...HIT, id: '3', now: { x: 25, y: -1, isGuess: false } },
      ],
    });
    expect(hits).toEqual([
      ['50', '50', 'var(--frost)'],
      ['0', '0', 'var(--fire)'],
    ]);
    expect(classes).toEqual(['mark hit', 'mark hit guess']);
  });

  it('has a ring with the icon and the stacks of what a player carries', async () => {
    const { rings, spells, stacks, classes } = await render({
      carried: [
        CARRIED,
        { ...CARRIED, id: '2', spellId: 8, stacks: 12, position: 1 },
        { ...CARRIED, id: '3', player: 'Warlock', now: { x: 0, y: 0, isGuess: true } },
        { ...CARRIED, id: '4', now: { x: -1, y: 0, isGuess: false } },
      ],
    });
    // The outer ring of a player is behind the icon of the inner one.
    expect(rings).toEqual([
      ['100', '100', 'var(--frost)', '0'],
      ['50', '50', 'var(--frost)', '1'],
      ['50', '50', 'var(--frost)', '0'],
    ]);
    expect(spells).toEqual([7, 8, 7]);
    expect(stacks).toEqual(['', '12', '']);
    expect(classes).toEqual(['mark carried guess', 'mark carried', 'mark carried']);
  });

  it('has a larger ring around the player whom the visitor chose, who has an outline', async () => {
    const { classes } = await render(
      { carried: [CARRIED, { ...CARRIED, id: '2', player: 'Warlock' }] },
      'Warlock',
    );
    expect(classes).toEqual(['mark carried chosen', 'mark carried']);
  });
});
