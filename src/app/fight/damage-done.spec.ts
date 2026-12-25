import { Location } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { filter, firstValueFrom } from 'rxjs';
import {
  at,
  BOSS,
  combatantInfo,
  hit,
  IMP,
  KILL,
  MAGE,
  melee,
  OTHER_BOSS,
  START,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { creatureId } from '../combat-log/unit';
import { DamageDone } from './damage-done';

describe('DamageDone', () => {
  const [mage, warlock, imp] = [unit(MAGE), unit(WARLOCK), unit(IMP, '0x2112')];
  const [boss, otherBoss] = [unit(BOSS), unit(OTHER_BOSS)];
  const [frostWarden, iceQueen] = [creatureId(BOSS), creatureId(OTHER_BOSS)];

  /** What happens in a kill that takes 60 seconds. */
  const EVENTS = [
    at(100, combatantInfo(MAGE, 1482)),
    at(100, combatantInfo(WARLOCK, 1490)),
    at(105, `SPELL_SUMMON,${warlock},${imp},688,"Summon Imp",32`),
    at(110, hit(mage, boss, {}, { amount: 600, critical: true })),
    at(120, hit(imp, boss, {}, { amount: 100, spell: '7799,"Firebolt",4' })),
    at(130, hit(warlock, otherBoss, {}, { amount: 200, spell: '17483,"Shadow Bolt",32' })),
    at(150, melee(mage, boss, { amount: 50 })),
  ];

  async function render(address = '', events = EVENTS) {
    const { fight } = readFight(at(100, START), ...events, at(160, KILL));

    @Component({ imports: [DamageDone], template: '<app-damage-done [fight]="fight" />' })
    class Page {
      protected readonly fight = fight;
    }

    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '', component: Page }])] });
    const { fixture } = await RouterTestingHarness.create(`/${address}`);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const read = ({ textContent }: Element) => textContent.replace(/\s+/g, ' ').trim();
    const texts = (parent: ParentNode, selector: string) =>
      [...parent.querySelectorAll(selector)].map(read);
    const selects = [...page.querySelectorAll('select')];
    return {
      address: () => decodeURIComponent(TestBed.inject(Router).url),
      titles: () => texts(page, 'thead th'),
      /** The first columns of each row. */
      rows: (columns = 2) =>
        [...page.querySelectorAll('tbody tr')].map((row) => texts(row, 'th, td').slice(0, columns)),
      total: () => texts(page, 'tfoot th, tfoot td'),
      region: () => page.querySelector('[role=region]')?.getAttribute('aria-label'),
      grouping: () => texts(page, '[aria-current]'),
      links: () => texts(page, 'a'),
      status: () => texts(page, '[role=status]'),
      hasChart: () => page.querySelector('app-time-chart') !== null,
      options: () => selects.map((select) => texts(select, 'option')),
      chosen: () => selects.flatMap(({ selectedOptions }) => [...selectedOptions].map(read)),
      follow: async (name: string) => {
        const links = [...page.querySelectorAll('a')];
        links.find((link) => read(link) === name)?.click();
        await fixture.whenStable();
      },
      goBack: async () => {
        // The site does this when it starts.
        TestBed.inject(Router).setUpLocationChangeListener();
        const back = firstValueFrom(
          TestBed.inject(Router).events.pipe(filter((event) => event instanceof NavigationEnd)),
        );
        TestBed.inject(Location).back();
        await back;
        await fixture.whenStable();
      },
      /** Chooses an option of a filter: the first is for players, and the second for targets. */
      choose: async (filter: 0 | 1, value: string) => {
        const select = selects[filter];
        if (select) {
          select.value = value;
          select.dispatchEvent(new Event('change'));
        }
        await fixture.whenStable();
      },
      /** Moves an end of the slider under the chart. */
      slide: async (end: 'Start' | 'End', second: number) => {
        const input = page.querySelector<HTMLInputElement>(`[aria-label=${end}]`);
        if (input) {
          input.valueAsNumber = second;
          input.dispatchEvent(new Event('input'));
        }
        await fixture.whenStable();
      },
    };
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the damage of each player, with that of their pets', async () => {
    const page = await render();
    expect(page.titles()).toEqual([
      'Player',
      'Damage',
      'Share',
      'Per second',
      'Hits',
      'Average hit',
      'Critical',
    ]);
    expect(page.rows(7)).toEqual([
      ['Ilvara Dawnwhisper Mage', '650', '68.4%', '10.8', '2', '325', '50.0%'],
      ['Morthan Duskweaver Warlock', '300', '31.6%', '5.0', '2', '150', '0.0%'],
    ]);
    expect(page.total()).toEqual(['Total', '950', '100.0%', '15.8', '4', '238', '25.0%']);
    expect(page.grouping()).toEqual(['Player']);
  });

  it('shows the damage of each ability', async () => {
    const page = await render();
    await page.follow('Ability');
    expect(page.address()).toBe('/?by=ability');
    expect(page.grouping()).toEqual(['Ability']);
    expect(page.rows()).toEqual([
      ['Frostbolt', '600'],
      ['Shadow Bolt', '200'],
      ['Firebolt Imp', '100'],
      ['Melee', '50'],
    ]);
  });

  it('shows the damage to each target', async () => {
    const page = await render();
    await page.follow('Target');
    expect(page.address()).toBe('/?by=target');
    expect(page.rows()).toEqual([
      ['Frost Warden', '750'],
      ['Ice Queen', '200'],
    ]);
  });

  it('opens the abilities of a player', async () => {
    const page = await render();
    await page.follow('Morthan Duskweaver');
    expect(page.address()).toBe(`/?player=${WARLOCK}&by=ability`);
    expect(page.chosen()).toEqual(['Morthan Duskweaver', 'All targets']);
    expect(page.region()).toBe('Damage by ability, Morthan Duskweaver');
    expect(page.rows(3)).toEqual([
      ['Shadow Bolt', '200', '66.7%'],
      ['Firebolt Imp', '100', '33.3%'],
    ]);
  });

  it('opens the players who hurt a target', async () => {
    const page = await render('?by=target');
    await page.follow('Frost Warden');
    expect(page.address()).toBe(`/?by=player&target=${frostWarden}`);
    expect(page.chosen()).toEqual(['All players', 'Frost Warden']);
    expect(page.rows()).toEqual([
      ['Ilvara Dawnwhisper Mage', '650'],
      ['Morthan Duskweaver Warlock', '100'],
    ]);
  });

  it('opens the abilities of a player on a target', async () => {
    const page = await render(`?by=target&player=${WARLOCK}`);
    await page.follow('Ice Queen');
    expect(page.address()).toBe(`/?by=ability&player=${WARLOCK}&target=${iceQueen}`);
    expect(page.region()).toBe('Damage by ability, Morthan Duskweaver, Ice Queen');
    expect(page.rows()).toEqual([['Shadow Bolt', '200']]);
  });

  it('lists the players by name and the targets by damage', async () => {
    // The log does not name a player who does nothing.
    const idle = at(101, combatantInfo('Player-5001-0B0B0B0B', 1484));
    const page = await render('', [idle, ...EVENTS]);
    expect(page.options()).toEqual([
      ['All players', 'Ilvara Dawnwhisper', 'Morthan Duskweaver'],
      ['All targets', 'Frost Warden', 'Ice Queen'],
    ]);
  });

  it('filters by player and by target, and shows everything again', async () => {
    const page = await render();
    await page.choose(0, MAGE);
    expect(page.rows()).toEqual([
      ['Frostbolt', '600'],
      ['Melee', '50'],
    ]);
    await page.choose(0, '');
    expect(page.address()).toBe('/?by=ability');
    expect(page.rows()).toHaveLength(4);
    await page.choose(1, iceQueen);
    expect(page.address()).toBe(`/?by=ability&target=${iceQueen}`);
    expect(page.rows()).toEqual([['Shadow Bolt', '200']]);
  });

  it('only shows the part of the fight that the visitor chooses', async () => {
    const page = await render();
    await page.slide('Start', 20);
    await page.slide('End', 50);
    expect(page.rows(4)).toEqual([['Morthan Duskweaver Warlock', '300', '100.0%', '10.0']]);
    await vi.waitFor(() => {
      expect(page.address()).toBe('/?from=20&to=50');
    });
  });

  it('only changes the address once the part of the fight stays the same for a while', async () => {
    const page = await render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    vi.useFakeTimers();
    for (const second of [10, 15, 20]) {
      void page.slide('Start', second);
      await vi.advanceTimersByTimeAsync(290);
    }
    expect(navigate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(20);
    expect(navigate).toHaveBeenCalledOnce();
  });

  it('goes back to the choice before, whatever part of the fight the visitor chose', async () => {
    const page = await render();
    await page.follow('Target');
    await page.slide('Start', 20);
    await vi.waitFor(() => {
      expect(page.address()).toBe('/?by=target&from=20');
    });
    await page.goBack();
    expect(page.address()).toBe('/');
    expect(page.grouping()).toEqual(['Player']);
    expect(page.total().slice(0, 2)).toEqual(['Total', '950']);
  });

  it('keeps the part of the fight when the visitor chooses something else at once', async () => {
    const page = await render();
    await page.slide('Start', 20);
    await page.follow('Target');
    expect(page.rows()).toEqual([
      ['Ice Queen', '200'],
      ['Frost Warden', '150'],
    ]);
    await vi.waitFor(() => {
      expect(page.address()).toBe('/?by=target&from=20');
    });
  });

  it('forgets a part of the fight that is not in the address yet when the visitor goes back', async () => {
    const page = await render();
    await page.follow('Target');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    await page.slide('Start', 20);
    await page.goBack();
    expect(page.total().slice(0, 2)).toEqual(['Total', '950']);
    // Long enough to save it.
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(navigate).not.toHaveBeenCalled();
    expect(page.address()).toBe('/');
  });

  it('opens what the address has', async () => {
    const page = await render(`?by=target&player=${MAGE}&target=${frostWarden}&from=45&to=55`);
    expect(page.grouping()).toEqual(['Target']);
    expect(page.chosen()).toEqual(['Ilvara Dawnwhisper', 'Frost Warden']);
    expect(page.rows(4)).toEqual([['Frost Warden', '50', '100.0%', '5.0']]);
  });

  it('shows everything if the address is about another fight', async () => {
    const page = await render('?by=pet&player=Player-1&target=1&from=100&to=200');
    expect(page.chosen()).toEqual(['All players', 'All targets']);
    expect(page.grouping()).toEqual(['Player']);
    expect(page.total().slice(0, 2)).toEqual(['Total', '950']);
  });

  it.each([
    ['a pet whose owner is unknown', 'Unknown player', [hit(imp, boss)]],
    ['somebody who is not in the raid', 'Unknown player', [hit(unit(MAGE, '0x518'), boss)]],
    [
      'a player whose name is unknown',
      'Unknown player Warlock',
      [combatantInfo(WARLOCK, 1490), hit(boss, imp, { owner: WARLOCK }), hit(imp, boss)],
    ],
  ])('shows the damage of %s, without a link', async (_, name, events) => {
    const page = await render(
      '',
      events.map((fields) => at(120, fields)),
    );
    expect(page.rows()).toEqual([[name, '100']]);
    expect(page.links()).toEqual(['Player', 'Ability', 'Target']);
  });

  it.each([
    ['the raid did nothing', '', [], 'The raid did no damage in this try.', false],
    [
      'the player did nothing to the target',
      `?player=${MAGE}&target=${iceQueen}`,
      EVENTS,
      'Ilvara Dawnwhisper did no damage to Ice Queen in this try.',
      false,
    ],
    [
      'the player did nothing at that time',
      `?player=${MAGE}&from=20&to=40`,
      EVENTS,
      'Ilvara Dawnwhisper did no damage in this part of the fight.',
      true,
    ],
  ])('says so if %s', async (_, address, events, message, hasChart) => {
    const page = await render(address, events);
    expect(page.status()).toEqual([message]);
    expect(page.rows()).toEqual([]);
    expect(page.hasChart()).toBe(hasChart);
  });
});
