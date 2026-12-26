import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  at,
  cast,
  combatantInfo,
  KILL,
  MAGE,
  START,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { goBack } from '../fight/testing/go-back';
import { HeatmapStage } from './heatmap-stage';

describe('HeatmapStage', () => {
  const [mage, warlock] = [unit(MAGE), unit(WARLOCK)];

  /** A hall of 100 yards from the west to the east, and 50 from the north to the south. */
  const ROOM = {
    floor: [[0, 0, 0, 100, 50, 100, 50, 0]],
    frame: { south: 0, north: 50, east: 0, west: 100 },
  };

  /** The mage stays in the northwest until the last second. The warlock is only seen in the southeast. */
  const EVENTS = [
    at(100, combatantInfo(MAGE, 1482)),
    at(100, combatantInfo(WARLOCK, 1490)),
    ...[100, 104, 108, 110].map((second) => at(second, cast(mage, { x: 45, y: 90 }))),
    at(100, cast(warlock, { x: 5, y: 10 })),
    at(103, cast(warlock, { x: 5, y: 10 })),
  ];

  /** Opens this address after the one of the start, which the back button goes to. */
  async function render(address = '') {
    const { fight } = readFight(at(100, START), ...EVENTS, at(112, KILL));

    @Component({
      imports: [HeatmapStage],
      template: '<app-heatmap-stage [fight]="fight" [room]="room" />',
    })
    class Page {
      protected readonly fight = fight;
      protected readonly room = ROOM;
    }

    const routes = [
      { path: 'start', children: [] },
      { path: '', component: Page },
    ];
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    const harness = await RouterTestingHarness.create('/start');
    await harness.navigateByUrl(`/${address}`);
    const { fixture } = harness;
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const text = (selector: string) =>
      page.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim();
    return {
      text,
      address: () => decodeURIComponent(TestBed.inject(Router).url),
      label: () => page.querySelector('app-heat-areas svg')?.getAttribute('aria-label'),
      viewBoxes: () =>
        [...page.querySelectorAll('[role=img]')].map((image) => image.getAttribute('viewBox')),
      colors: () =>
        [...page.querySelectorAll<SVGElement>('app-heat-areas g path')].map(
          ({ style }) => style.fill,
        ),
      legend: () =>
        [...page.querySelectorAll<HTMLElement>('.keys span')].map(({ style }) => style.background),
      click: async (selector: string, position = 0) => {
        page.querySelectorAll<HTMLElement>(selector)[position]?.click();
        await fixture.whenStable();
      },
      focused: () => document.activeElement?.getAttribute('aria-label'),
    };
  }

  it('shows where the whole raid was, on top of its room', async () => {
    const page = await render();
    expect(page.text('.field')).toBe('Whole raid');
    expect(page.label()).toBe(
      'Heatmap of the raid, with the most time in the northwest of the room',
    );
    expect(page.viewBoxes()).toEqual(['-100 -50 100 50', '-100 -50 100 50']);
    expect(page.colors()).toEqual(
      [95, 80, 60, 40, 20].map((share) => `var(--heat-${share.toString()})`),
    );
    // From the least time to the most.
    expect(page.legend()).toEqual(page.colors());
    expect(page.text('.legend')).toBe('Less time More time');
    expect(page.text('[role=status]')).toBe('');
    expect(page.text('.range')).toBeUndefined();
  });

  it('shows only the players that the visitor chooses, and all of them again', async () => {
    const page = await render('?by=player');
    await page.click('[type=checkbox]', 1);
    expect(page.address()).toBe(`/?player=${WARLOCK}`);
    expect(page.label()).toContain(
      'Heatmap of Morthan Duskweaver, with the most time in the southeast',
    );
    await page.click('[type=checkbox]', 0);
    expect(page.address()).toBe(`/?player=${WARLOCK},${MAGE}`);
    expect(page.text('.field')).toBe('2 players');
    expect(page.label()).toContain('Heatmap of Ilvara Dawnwhisper and Morthan Duskweaver, with');
    await page.click('[aria-label="Show the whole raid"]');
    expect(page.address()).toBe('/');
    expect(page.label()).toContain('Heatmap of the raid');
    await goBack();
    expect(page.address()).toBe('/start');
  });

  it('starts with the player of the other views, and ignores one who is not in the raid', async () => {
    const page = await render(`?player=${WARLOCK},Player-1`);
    expect(page.text('.field')).toBe('1 player');
    expect(page.label()).toContain('Heatmap of Morthan Duskweaver');
  });

  it('shows only the part of the fight that the visitor chose, and all of it again', async () => {
    const page = await render(`?player=${WARLOCK}&from=8&to=10`);
    expect(page.text('.range')).toBe('0:08 to 0:10 Show whole fight');
    expect(page.label()).toBeUndefined();
    expect(page.text('[role=status]')).toBe(
      'The log does not tell where Morthan Duskweaver was in this part of the fight.',
    );
    await page.click('.range button');
    expect(page.address()).toBe(`/?player=${WARLOCK}`);
    expect(page.label()).toContain('southeast');
    expect(page.focused()).toBe('Heatmap');
  });
});
