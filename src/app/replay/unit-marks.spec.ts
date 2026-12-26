import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import type { CastMoment } from '../combat-log/cast-track';
import { inventSpell } from '../combat-log/testing/invented-spell';
import type { Moment } from '../combat-log/track';
import { MarkerSign } from './marker-sign';
import type { ReplayUnit } from './replay';
import { UnitMarks } from './unit-marks';
import { UnitSign } from './unit-sign';

describe('UnitMarks', () => {
  /** A part of the ground from 0 to 50 yards in the north, and from 0 to 100 in the west. */
  const BOX = { x: -100, y: -50, width: 100, height: 50 };

  function create(
    role: ReplayUnit['role'],
    name: string,
    { isDead = false, ...now }: Partial<Moment> & { isDead?: boolean } = {},
  ): ReplayUnit {
    const moment = { x: 25, y: 50, facing: 0, health: 1, isGuess: false, ...now };
    return { id: name, name, role, color: 'var(--mage)', isDead, now: moment };
  }

  async function render(units: ReplayUnit[], inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(UnitMarks);
    Object.entries({ box: BOX, units, markers: [], ...inputs }).forEach(([name, value]) => {
      fixture.componentRef.setInput(name, value);
    });
    const clicked: string[] = [];
    fixture.componentInstance.clicked.subscribe((id) => clicked.push(id));
    await fixture.whenStable();
    const marks = fixture.nativeElement as HTMLElement;
    // jsdom does not have a layout. A yard is 10 pixels here.
    marks.getBoundingClientRect = () => new DOMRect(30, 20, 1000, 500);
    let place = { clientX: 0, clientY: 0 };
    const list = (selector: string) => [...marks.querySelectorAll<HTMLElement>(selector)];
    const placeOf = ({ style }: HTMLElement) =>
      ['--left', '--top'].map((name) => style.getPropertyValue(name));
    return {
      clicked,
      isHidden: marks.getAttribute('aria-hidden'),
      isLink: () => marks.classList.contains('link'),
      signs: () => list('app-unit-sign').map((sign) => [...placeOf(sign), sign.className]),
      /** What the signs of the units draw. */
      drawings: () =>
        fixture.debugElement.queryAll(By.directive(UnitSign)).map(({ componentInstance }) => {
          const sign = componentInstance as UnitSign;
          const { color, isCreature, health, isDead, facing } = sign;
          return [color(), isCreature(), health(), isDead(), facing()];
        }),
      markers: () =>
        fixture.debugElement
          .queryAll(By.directive(MarkerSign))
          .map(({ componentInstance, nativeElement }) => [
            (componentInstance as MarkerSign).marker(),
            ...placeOf(nativeElement as HTMLElement),
          ]),
      names: () => list('span').map(({ textContent }) => textContent),
      firstNames: () => list('span.first').map(({ textContent }) => textContent),
      /** The spells that the drawing names, and where. */
      casts: () =>
        list('app-cast-bar').map((bar) => [
          ...placeOf(bar),
          bar.textContent.replace(/\s+/g, ' ').trim(),
          bar.className,
        ]),
      /** Sends an event of a pointer that is on this place of the ground. */
      point: async (type: string, x: number, y: number, pointerType = 'mouse') => {
        place = { clientX: 30 + 10 * (100 - y), clientY: 20 + 10 * (50 - x) };
        const button = marks.querySelector('app-unit-sign') ?? marks;
        button.dispatchEvent(new PointerEvent(type, { pointerType, bubbles: true, ...place }));
        await fixture.whenStable();
      },
      click: () => {
        marks.dispatchEvent(new MouseEvent('click', place));
      },
      move: async (newUnits: ReplayUnit[]) => {
        fixture.componentRef.setInput('units', newUnits);
        await fixture.whenStable();
      },
    };
  }

  it('shows everybody at their place, with the players on top and the dead at the bottom', async () => {
    const { signs, isHidden } = await render([
      create('player', 'Arvendel Thornwell', { x: 50, y: 100 }),
      create('boss', 'Frost Warden', { x: 0, y: 0 }),
      create('add', 'Imp', { x: 25, y: 80 }),
      create('player', 'Brenna Thornwell', { x: 40, y: 50, isDead: true }),
      create('friend', 'Ice Queen', { isGuess: true }),
    ]);
    expect(signs()).toEqual([
      ['50', '20', 'sign player dead'],
      ['100', '100', 'sign boss'],
      ['50', '50', 'sign friend guess'],
      ['20', '50', 'sign add'],
      ['0', '0', 'sign player'],
    ]);
    // The health bars tell this to those who do not see it.
    expect(isHidden).toBe('true');
  });

  it('draws everybody as they are at that time', async () => {
    const { drawings } = await render([
      { ...create('friend', 'Snow Owl', { facing: 2 }), color: 'var(--gain)' },
      create('add', 'Imp', { health: 0.25, facing: 1.5 }),
      create('player', 'Arvendel Thornwell', { health: 0.5, facing: 3 }),
      create('player', 'Brenna Thornwell', { health: 0, isDead: true }),
    ]);
    expect(drawings()).toEqual([
      ['var(--mage)', false, 0, true, 0],
      ['var(--gain)', true, 1, false, 2],
      ['var(--mage)', true, 0.25, false, 1.5],
      ['var(--mage)', false, 0.5, false, 3],
    ]);
  });

  it('leaves out dead adds, and everybody who is not there or outside of the drawing', async () => {
    const { signs } = await render([
      create('add', 'Imp', { isDead: true }),
      { ...create('add', 'Imp 2'), now: undefined },
      create('player', 'Arvendel Thornwell', { x: 51 }),
      create('boss', 'Frost Warden', { isDead: true }),
    ]);
    expect(signs()).toEqual([['50', '50', 'sign boss dead']]);
  });

  it('shows the raid markers on the ground', async () => {
    const { markers } = await render([], {
      markers: [
        { marker: 0, x: 40, y: 101, from: 0, to: Infinity },
        { marker: 3, x: 40, y: 90, from: 0, to: Infinity },
        { marker: 6, x: 0, y: 50, from: 0, to: Infinity },
      ],
    });
    expect(markers()).toEqual([
      [3, '10', '20'],
      [6, '50', '100'],
    ]);
  });

  const UNITS = [
    create('player', 'Arvendel Thornwell', { x: 10, y: 90 }),
    create('player', 'Brenna Thornwell', { x: 10, y: 80 }),
    create('add', 'Imp', { x: 10, y: 60 }),
    create('boss', 'Frost Warden', { x: 10, y: 40 }),
    create('boss', 'Ice Queen', { x: 10, y: 20, isDead: true }),
    create('friend', 'Snow Owl', { x: 10, y: 10 }),
  ];

  it('names bosses and friends that are alive, and the player that the visitor chose', async () => {
    const { names, firstNames, signs } = await render(UNITS, { chosen: 'Brenna Thornwell' });
    expect(names()).toEqual(['Frost Warden', 'Snow Owl', 'Brenna']);
    expect(firstNames()).toEqual(['Brenna']);
    expect(signs().at(-1)).toEqual(['20', '80', 'sign player chosen']);
  });

  it('names everybody if the visitor wants that', async () => {
    const { names } = await render(UNITS, { hasAllNames: true });
    expect(names()).toEqual(['Ice Queen', 'Frost Warden', 'Snow Owl', 'Imp', 'Arvendel', 'Brenna']);
  });

  it('names the unit that is the nearest to the pointer', async () => {
    const { point, firstNames, isLink } = await render(UNITS);
    await point('pointermove', 10, 62);
    expect(firstNames()).toEqual(['Imp']);
    expect(isLink()).toBe(false);
    await point('pointermove', 10, 62.1);
    expect(firstNames()).toEqual([]);
    await point('pointermove', 11, 81);
    expect(firstNames()).toEqual(['Brenna']);
    expect(isLink()).toBe(true);
    await point('pointerleave', 11, 81);
    expect(firstNames()).toEqual([]);
  });

  it('has the spells of bosses and friends, and of the units that the visitor asks for', async () => {
    const cast = (name: string): CastMoment => {
      return { state: 'finished', spells: [inventSpell(name)], age: 0 };
    };
    const units = UNITS.map((unit) => ({ ...unit, cast: cast(`Spell of ${unit.name}`) }));
    const { point, casts } = await render(units.slice(0, 4), { chosen: 'Brenna Thornwell' });
    const boss = ['60', '80', 'has cast Spell of Frost Warden', 'boss finished'];
    const chosen = ['20', '80', 'has cast Spell of Brenna Thornwell', 'player first finished'];
    expect(casts()).toEqual([boss, chosen]);
    await point('pointermove', 10, 60);
    expect(casts()).toEqual([
      boss,
      ['40', '80', 'has cast Spell of Imp', 'add first finished'],
      chosen,
    ]);
  });

  it('does not have the spells of everybody, although it has their names', async () => {
    const cast: CastMoment = {
      state: 'casting',
      spells: [inventSpell('Frostbolt')],
      age: 0,
      progress: 0,
    };
    const units = [
      { ...create('player', 'Arvendel Thornwell'), cast },
      { ...create('friend', 'Snow Owl'), cast },
      create('boss', 'Frost Warden'),
    ];
    const { casts } = await render(units, { hasAllNames: true });
    expect(casts()).toEqual([['50', '50', 'casting Frostbolt', 'friend casting']]);
  });

  it('finds the nearest one of several, also when they move', async () => {
    const units = (y: number) => [create('player', 'Arvendel A', { y }), create('add', 'Imp')];
    const { point, move, firstNames } = await render(units(51));
    await point('pointermove', 25, 50.6);
    expect(firstNames()).toEqual(['Arvendel']);
    await move(units(51.9));
    expect(firstNames()).toEqual(['Imp']);
  });

  it('finds the one on top of several at the same place, which is first of all the chosen one', async () => {
    const units = [
      create('player', 'Arvendel Thornwell'),
      create('player', 'Brenna Thornwell'),
      create('player', 'Corwin Thornwell', { isDead: true }),
      create('add', 'Imp'),
    ];
    const { point, firstNames } = await render(units);
    await point('pointermove', 25, 51);
    expect(firstNames()).toEqual(['Brenna']);
    for (const chosen of ['Arvendel', 'Corwin']) {
      const other = await render(units, { chosen: `${chosen} Thornwell` });
      await other.point('pointermove', 25, 51);
      expect(other.firstNames()).toEqual([chosen]);
      expect(other.signs().at(-1)?.[2]).toContain('chosen');
    }
  });

  it('keeps a chosen boss behind the players, and lets the visitor click on it', async () => {
    const units = [create('boss', 'Frost Warden'), create('player', 'Arvendel', { x: 10 })];
    const { signs, point, click, clicked } = await render(units, { chosen: 'Frost Warden' });
    expect(signs().map(([, , className]) => className)).toEqual([
      'sign boss chosen',
      'sign player',
    ]);
    await point('pointermove', 25, 50);
    click();
    expect(clicked).toEqual(['Frost Warden']);
  });

  it('keeps the name that a finger asked for', async () => {
    const { point, firstNames } = await render(UNITS);
    await point('pointerdown', 10, 90, 'touch');
    await point('pointerleave', 10, 90, 'touch');
    expect(firstNames()).toEqual(['Arvendel']);
    await point('pointerdown', 40, 90, 'touch');
    expect(firstNames()).toEqual([]);
  });

  it('tells on which player or boss the visitor clicks, but not on others', async () => {
    const { point, click, clicked } = await render(UNITS);
    click();
    for (const y of [60, 10]) {
      await point('pointermove', 10, y);
      click();
    }
    await point('pointermove', 10, 40);
    click();
    await point('pointermove', 10, 90);
    click();
    expect(clicked).toEqual(['Frost Warden', 'Arvendel Thornwell']);
  });

  it('does not choose the player where the visitor starts or ends to drag the drawing', async () => {
    const { point, click, clicked } = await render([create('player', 'Arvendel Thornwell')]);
    await point('pointerdown', 25, 50);
    await point('pointermove', 25, 51);
    click();
    expect(clicked).toEqual([]);
    await point('pointerdown', 25, 51);
    click();
    expect(clicked).toEqual(['Arvendel Thornwell']);
  });
});
