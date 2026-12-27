import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  absorb,
  at,
  BOSS,
  combatantInfo,
  death,
  heal,
  hit,
  IMP,
  KILL,
  MAGE,
  melee,
  meleeLanded,
  NOBODY,
  OTHER_BOSS,
  shield,
  START,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { creatureId } from '../combat-log/unit';
import { type Analysis, DAMAGE_DONE, DAMAGE_TAKEN, HEALING, HEALING_TAKEN } from './analysis';
import { FightMeter } from './fight-meter';
import { goBack } from './testing/go-back';

describe('FightMeter', () => {
  const [mage, warlock, imp] = [unit(MAGE), unit(WARLOCK), unit(IMP, '0x2112')];
  const [boss, otherBoss] = [unit(BOSS), unit(OTHER_BOSS)];
  const [frostWarden, iceQueen] = [creatureId(BOSS), creatureId(OTHER_BOSS)];

  /** What happens in a kill that takes 60 seconds. */
  const EVENTS = [
    at(100, combatantInfo(MAGE, 1482)),
    at(100, combatantInfo(WARLOCK, 1490)),
    at(105, `SPELL_SUMMON,${warlock},${imp},688,"Summon Imp",32`),
    at(110, hit(mage, boss, {}, { amount: 600, critical: true })),
    at(112, meleeLanded(boss, mage, { amount: 500, absorbed: 100, blocked: 30 })),
    at(112, absorb(boss, mage, mage, 100)),
    at(114, hit(boss, mage, {}, { amount: 200, resisted: 60 })),
    at(116, hit(NOBODY, warlock, {}, { amount: 200, spell: '10,"Blizzard",16' })),
    at(120, hit(imp, boss, {}, { amount: 100, spell: '7799,"Firebolt",4' })),
    at(124, heal(warlock, warlock, { amount: 400, overhealing: 200, critical: true })),
    at(126, heal(warlock, mage, { amount: 100 })),
    at(130, hit(warlock, otherBoss, {}, { amount: 200, spell: '17483,"Shadow Bolt",32' })),
    at(140, shield('REMOVED', mage, mage, 300)),
    at(150, melee(mage, boss, { amount: 50 })),
  ];

  async function render(address = '', events = EVENTS, analysis = DAMAGE_DONE, start = START) {
    const { fight } = readFight(at(100, start), ...events, at(160, KILL));
    const chosen = signal(analysis);

    @Component({
      imports: [FightMeter],
      template: '<app-fight-meter [fight]="fight" [analysis]="analysis()" />',
    })
    class Page {
      protected readonly fight = fight;
      protected readonly analysis = chosen;
    }

    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '', component: Page }])] });
    const { fixture } = await RouterTestingHarness.create(`/${address}`);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const read = ({ textContent }: Element) => textContent.replace(/\s+/g, ' ').trim();
    const texts = (parent: ParentNode, selector: string) =>
      [...parent.querySelectorAll(selector)].map(read);
    const selects = () => [...page.querySelectorAll('select')];
    return {
      heading: () => texts(page, 'h2'),
      address: () => decodeURIComponent(TestBed.inject(Router).url),
      titles: () => texts(page, 'thead th'),
      /** The first columns of each row. */
      rows: (columns = 2) =>
        [...page.querySelectorAll('tbody tr')].map((row) => texts(row, 'th, td').slice(0, columns)),
      total: () => texts(page, 'tfoot th, tfoot td'),
      note: () => texts(page, '.note'),
      /** The name of each table. */
      regions: () =>
        [...page.querySelectorAll('[role=region]')].map((region) =>
          region.getAttribute('aria-label'),
        ),
      region: () => page.querySelector('[role=region]')?.getAttribute('aria-label'),
      grouping: () => texts(page, '[aria-current]'),
      links: () => texts(page, 'a'),
      status: () => texts(page, '[role=status]'),
      chart: () => texts(page, 'figcaption b'),
      summary: () => page.querySelector('.plot')?.getAttribute('aria-label'),
      legend: () => texts(page, 'figure li'),
      colors: () =>
        [...page.querySelectorAll<HTMLElement>('figure .key')].map(({ style }) => style.background),
      comparison: () => texts(page, 'summary .field'),
      /** Ticks a player to compare, or removes the tick. */
      compare: async (name: string) => {
        const labels = [...page.querySelectorAll('app-player-picker label')];
        labels
          .find((label) => read(label).startsWith(name))
          ?.querySelector('input')
          ?.click();
        await fixture.whenStable();
      },
      options: () => selects().map((select) => texts(select, 'option')),
      chosen: () => selects().flatMap(({ selectedOptions }) => [...selectedOptions].map(read)),
      show: async (other: Analysis) => {
        chosen.set(other);
        await fixture.whenStable();
      },
      follow: async (name: string) => {
        const links = [...page.querySelectorAll('a')];
        links.find((link) => read(link) === name)?.click();
        await fixture.whenStable();
      },
      goBack: async () => {
        await goBack();
        await fixture.whenStable();
      },
      /** Chooses an option of the filter for players, for abilities, or for targets or sources. */
      choose: async (filter: 0 | 1 | 2, value: string) => {
        const select = selects()[filter];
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
    expect(page.heading()).toEqual(['Damage done']);
    expect(page.chart()).toEqual(['Damage per second']);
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
    expect(page.note()).toEqual([]);
  });

  it('shows the damage that each player took, and what kept it lower', async () => {
    const page = await render('', EVENTS, DAMAGE_TAKEN);
    expect(page.heading()).toEqual(['Damage taken']);
    expect(page.chart()).toEqual(['Damage per second']);
    expect(page.titles()).toEqual([
      'Player',
      'Damage',
      'Share',
      'Per second',
      'Hits',
      'Average hit',
      'Absorbed',
      'Blocked',
      'Resisted',
    ]);
    expect(page.rows(9)).toEqual([
      ['Ilvara Dawnwhisper Mage', '800', '80.0%', '13.3', '2', '400', '100', '30', '60'],
      ['Morthan Duskweaver Warlock', '200', '20.0%', '3.3', '1', '200', '0', '0', '0'],
    ]);
    expect(page.total()).toEqual([
      'Total',
      '1,000',
      '100.0%',
      '16.7',
      '3',
      '333',
      '100',
      '30',
      '60',
    ]);
    expect(page.note()).toEqual([
      'The damage includes what shields absorbed, but not what was blocked or resisted.',
    ]);
  });

  it('shows the healing of each player, with their shields', async () => {
    const page = await render('', EVENTS, HEALING);
    expect(page.heading()).toEqual(['Healing']);
    expect(page.chart()).toEqual(['Healing per second']);
    expect(page.titles()).toEqual([
      'Player',
      'Healing',
      'Share',
      'Per second',
      'Overhealing',
      'Absorbed',
      'Heals',
      'Average heal',
      'Critical',
    ]);
    expect(page.rows(9)).toEqual([
      ['Morthan Duskweaver Warlock', '300', '75.0%', '5.0', '40.0%', '0', '2', '150', '50.0%'],
      ['Ilvara Dawnwhisper Mage', '100', '25.0%', '1.7', '75.0%', '100', '1', '100', '0.0%'],
    ]);
    expect(page.total()).toEqual([
      'Total',
      '400',
      '100.0%',
      '6.7',
      '55.6%',
      '100',
      '3',
      '133',
      '33.3%',
    ]);
    expect(page.note()).toEqual([
      'The healing includes what shields absorbed, but not the overhealing.',
    ]);
  });

  it('shows the healing that each player got, and from whom', async () => {
    const page = await render('', EVENTS, HEALING_TAKEN);
    expect(page.heading()).toEqual(['Healing taken']);
    expect(page.chart()).toEqual(['Healing per second']);
    expect(page.rows(5)).toEqual([
      ['Ilvara Dawnwhisper Mage', '200', '50.0%', '3.3', '60.0%'],
      ['Morthan Duskweaver Warlock', '200', '50.0%', '3.3', '50.0%'],
    ]);
  });

  it('shows how much of the healing of a player came from each healer, under the abilities', async () => {
    const page = await render(`?player=${MAGE}`, EVENTS, HEALING_TAKEN);
    expect(page.regions()).toEqual([
      'Healing taken by ability, Ilvara Dawnwhisper',
      'Healing taken by source, Ilvara Dawnwhisper',
    ]);
    expect(page.rows(3)).toEqual([
      ['Power Word: Shield', '100', '50.0%'],
      ['Heal', '100', '50.0%'],
      ['Ilvara Dawnwhisper Mage', '100', '50.0%'],
      ['Morthan Duskweaver Warlock', '100', '50.0%'],
    ]);
  });

  it('shows how much of the healing of a player went to each target, under the abilities', async () => {
    const page = await render(`?player=${WARLOCK}`, EVENTS, HEALING);
    expect(page.regions()).toEqual([
      'Healing by ability, Morthan Duskweaver',
      'Healing by target, Morthan Duskweaver',
    ]);
    expect(page.rows(3)).toEqual([
      ['Heal', '300', '100.0%'],
      ['Morthan Duskweaver Warlock', '200', '66.7%'],
      ['Ilvara Dawnwhisper Mage', '100', '33.3%'],
    ]);
    await page.slide('Start', 25);
    expect(page.rows(3)).toEqual([
      ['Heal', '100', '100.0%'],
      ['Ilvara Dawnwhisper Mage', '100', '100.0%'],
    ]);
    await page.follow('Ilvara Dawnwhisper');
    expect(page.address()).toContain(`target=${MAGE}`);
    expect(page.regions()).toEqual(['Healing by ability, Morthan Duskweaver, Ilvara Dawnwhisper']);
  });

  it.each([
    ['of the whole raid', '', HEALING],
    ['if the first table has them', `?player=${WARLOCK}&by=target`, HEALING],
    ['if there is no healing', `?player=${WARLOCK}&from=40&to=50`, HEALING_TAKEN],
    ['of damage', `?player=${WARLOCK}`, DAMAGE_DONE],
  ])('does not have a second table with the targets %s', async (_, address, analysis) => {
    const page = await render(address, EVENTS, analysis);
    expect(page.regions().length).toBeLessThanOrEqual(1);
  });

  it('compares players on the chart, and leaves the table as it is', async () => {
    const page = await render('?by=player');
    const rows = page.rows();
    expect(page.comparison()).toEqual(['No players']);
    expect(page.legend()).toEqual([]);
    await page.compare('Morthan');
    await page.compare('Ilvara');
    expect(page.address()).toBe(`/?by=player&compare=${WARLOCK},${MAGE}`);
    expect(page.comparison()).toEqual(['2 players']);
    expect(page.legend()).toEqual(['Morthan Duskweaver', 'Ilvara Dawnwhisper']);
    expect(page.summary()).toBe(
      'Damage per second: Morthan Duskweaver highest at 0:30, with 200; Ilvara Dawnwhisper highest at 0:10, with 600',
    );
    expect(page.rows()).toEqual(rows);
    expect(page.colors()).toEqual(['var(--line-1)', 'var(--line-2)']);
    await page.compare('Morthan');
    expect(page.legend()).toEqual(['Ilvara Dawnwhisper']);
    // The others keep their color.
    expect(page.colors()).toEqual(['var(--line-2)']);
    await page.compare('Ilvara');
    expect(page.address()).toBe('/?by=player');
    expect(page.legend()).toEqual([]);
  });

  it('compares players with the chosen ability, whichever player the table is about', async () => {
    const page = await render(`?player=${MAGE}&ability=Frostbolt&compare=${WARLOCK},${MAGE}`);
    expect(page.summary()).toBe(
      'Damage per second: Morthan Duskweaver highest at 0:00, with 0; Ilvara Dawnwhisper highest at 0:10, with 600',
    );
    expect(page.rows()).toEqual([['Frost Warden', '600']]);
  });

  it('names a healer whom the log does not name', async () => {
    const events = [
      combatantInfo(WARLOCK, 1490),
      hit(boss, imp, { owner: WARLOCK }),
      heal(imp, mage, { amount: 100 }),
    ].map((fields) => at(120, fields));
    const page = await render('?by=source', events, HEALING_TAKEN);
    expect(page.rows()).toEqual([['Unknown player Warlock', '100']]);
  });

  it('only offers to compare a single player if the address already does', async () => {
    const events = [at(110, hit(mage, boss))];
    const page = await render(`?compare=${MAGE}`, events);
    expect(page.comparison()).toEqual(['1 player']);
    await page.compare('Ilvara');
    expect(page.address()).toBe('/');
    expect(page.comparison()).toEqual([]);
  });

  it('ignores players in the address that the fight does not have', async () => {
    const page = await render(`?compare=Player-1,${MAGE},${MAGE}`);
    expect(page.legend()).toEqual(['Ilvara Dawnwhisper']);
  });

  it('shows a shield that ended before it absorbed anything', async () => {
    const page = await render('?from=30&to=50', EVENTS, HEALING);
    expect(page.rows(9)).toEqual([
      ['Ilvara Dawnwhisper Mage', '0', '0.0%', '0.0', '100.0%', '0', '0', '0', '0.0%'],
    ]);
  });

  it.each([
    [
      DAMAGE_DONE,
      'Target',
      [
        ['Frostbolt', '600'],
        ['Shadow Bolt', '200'],
        ['Firebolt Imp', '100'],
        ['Melee', '50'],
      ],
      [
        ['Frost Warden', '750'],
        ['Ice Queen', '200'],
      ],
    ],
    [
      DAMAGE_TAKEN,
      'Source',
      [
        ['Melee', '600'],
        ['Frostbolt', '200'],
        ['Blizzard', '200'],
      ],
      [
        ['Frost Warden', '800'],
        ['Unknown', '200'],
      ],
    ],
    [
      HEALING,
      'Target',
      [
        ['Heal', '300'],
        ['Power Word: Shield', '100'],
      ],
      [
        ['Ilvara Dawnwhisper Mage', '200'],
        ['Morthan Duskweaver Warlock', '200'],
      ],
    ],
  ])('groups $0.id by ability and by $1', async (analysis, unitName, abilities, units) => {
    const page = await render('', EVENTS, analysis);
    await page.follow('Ability');
    expect(page.address()).toBe('/?by=ability');
    expect(page.grouping()).toEqual(['Ability']);
    expect(page.rows()).toEqual(abilities);
    await page.follow(unitName);
    expect(page.address()).toBe(`/?by=${unitName.toLowerCase()}`);
    expect(page.rows()).toEqual(units);
  });

  it.each([
    ['', 'Player'],
    [`?player=${WARLOCK}`, 'Ability'],
    [`?player=${WARLOCK}&ability=Firebolt/Imp`, 'Target'],
    [`?player=${WARLOCK}&ability=Firebolt/Imp&target=${frostWarden}`, 'Player'],
    [`?player=${WARLOCK}&by=player`, 'Player'],
  ])('starts with what can have several rows: "%s" by %s', async (address, grouping) => {
    const page = await render(address);
    expect(page.grouping()).toEqual([grouping]);
    expect(page.rows()).not.toEqual([]);
  });

  it('opens the abilities of a player', async () => {
    const page = await render();
    await page.follow('Morthan Duskweaver');
    expect(page.address()).toBe(`/?player=${WARLOCK}&by=ability`);
    expect(page.chosen()).toEqual(['Morthan Duskweaver', 'All abilities', 'All targets']);
    expect(page.region()).toBe('Damage done by ability, Morthan Duskweaver');
    expect(page.rows(3)).toEqual([
      ['Shadow Bolt', '200', '66.7%'],
      ['Firebolt Imp', '100', '33.3%'],
    ]);
  });

  it('opens the players that an ability hit', async () => {
    const page = await render('?by=ability', EVENTS, DAMAGE_TAKEN);
    await page.follow('Blizzard');
    expect(page.address()).toBe('/?by=player&ability=Blizzard');
    expect(page.region()).toBe('Damage taken by player, Blizzard');
    expect(page.rows()).toEqual([['Morthan Duskweaver Warlock', '200']]);
  });

  it('opens the players who hurt a target', async () => {
    const page = await render('?by=target');
    await page.follow('Frost Warden');
    expect(page.address()).toBe(`/?by=player&target=${frostWarden}`);
    expect(page.chosen()).toEqual(['All players', 'All abilities', 'Frost Warden']);
    expect(page.rows()).toEqual([
      ['Ilvara Dawnwhisper Mage', '650'],
      ['Morthan Duskweaver Warlock', '100'],
    ]);
  });

  it('opens one thing after the other, until there is nothing left to choose', async () => {
    const page = await render('?by=ability');
    await page.follow('Firebolt');
    expect(page.address()).toBe('/?by=player&ability=Firebolt/Imp');
    expect(page.chosen()).toEqual(['All players', 'Firebolt (Imp)', 'All targets']);
    await page.follow('Morthan Duskweaver');
    expect(page.address()).toBe(`/?by=target&ability=Firebolt/Imp&player=${WARLOCK}`);
    expect(page.region()).toBe('Damage done by target, Morthan Duskweaver, Firebolt (Imp)');
    expect(page.rows()).toEqual([['Frost Warden', '100']]);
    expect(page.links()).toEqual(['Player', 'Ability', 'Target']);
  });

  it('lists the players by name, and the rest by amount', async () => {
    // The log does not name a player who does nothing.
    const idle = at(100, combatantInfo('Player-5001-0B0B0B0B', 1484));
    const page = await render('', [idle, at(100, combatantInfo(WARLOCK, 1490)), ...EVENTS]);
    const players = ['All players', 'Ilvara Dawnwhisper', 'Morthan Duskweaver'];
    expect(page.options()).toEqual([
      players,
      ['All abilities', 'Frostbolt', 'Shadow Bolt', 'Firebolt (Imp)', 'Melee'],
      ['All targets', 'Frost Warden', 'Ice Queen'],
    ]);
    await page.show(DAMAGE_TAKEN);
    expect(page.options()).toEqual([
      players,
      ['All abilities', 'Melee', 'Frostbolt', 'Blizzard'],
      ['All sources', 'Frost Warden', 'Unknown'],
    ]);
  });

  it('filters by player, by ability and by target, and shows everything again', async () => {
    const page = await render();
    await page.choose(0, MAGE);
    expect(page.rows()).toEqual([
      ['Frostbolt', '600'],
      ['Melee', '50'],
    ]);
    await page.choose(0, '');
    expect(page.address()).toBe('/?by=ability');
    expect(page.rows()).toHaveLength(4);
    await page.choose(2, iceQueen);
    expect(page.address()).toBe(`/?by=ability&target=${iceQueen}`);
    expect(page.rows()).toEqual([['Shadow Bolt', '200']]);
    await page.choose(1, 'Shadow Bolt');
    expect(page.address()).toBe(`/?by=player&target=${iceQueen}&ability=Shadow Bolt`);
    expect(page.rows()).toEqual([['Morthan Duskweaver Warlock', '200']]);
  });

  it('keeps the grouping when the visitor shows everything again', async () => {
    const page = await render(`?by=player&player=${MAGE}`);
    await page.choose(0, '');
    expect(page.address()).toBe('/?by=player');
    expect(page.rows()).toHaveLength(2);
  });

  it('keeps the part of the fight when it shows another analysis', async () => {
    const page = await render('?by=target');
    await page.slide('End', 13);
    await page.show(DAMAGE_TAKEN);
    // This one has sources instead of targets.
    expect(page.grouping()).toEqual(['Player']);
    expect(page.rows()).toEqual([['Ilvara Dawnwhisper Mage', '600']]);
    await page.show(HEALING);
    expect(page.grouping()).toEqual(['Target']);
    expect(page.rows()).toEqual([['Ilvara Dawnwhisper Mage', '100']]);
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
    expect(page.chosen()).toEqual(['Ilvara Dawnwhisper', 'All abilities', 'Frost Warden']);
    expect(page.rows(4)).toEqual([['Frost Warden', '50', '100.0%', '5.0']]);
  });

  it('shows everything if the address is about another fight', async () => {
    const page = await render('?by=pet&player=Player-1&ability=a&target=1&from=100&to=200');
    expect(page.chosen()).toEqual(['All players', 'All abilities', 'All targets']);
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
    [DAMAGE_DONE, '', [], 'The raid did no damage in this try.'],
    [DAMAGE_TAKEN, '', [], 'The raid took no damage in this try.'],
    [HEALING, '', [], 'The raid did no healing in this try.'],
    [HEALING_TAKEN, '', [], 'The raid received no healing in this try.'],
    [
      DAMAGE_DONE,
      `?player=${MAGE}&target=${iceQueen}`,
      EVENTS,
      'Ilvara Dawnwhisper did no damage to Ice Queen in this try.',
    ],
    [
      DAMAGE_TAKEN,
      `?player=${WARLOCK}&ability=Frostbolt&source=${frostWarden}`,
      EVENTS,
      'Morthan Duskweaver took no Frostbolt damage from Frost Warden in this try.',
    ],
    [
      HEALING,
      `?player=${MAGE}&target=${WARLOCK}`,
      EVENTS,
      'Ilvara Dawnwhisper did no healing on Morthan Duskweaver in this try.',
    ],
  ])('says so if there is no $0.id for "$1"', async (analysis, address, events, message) => {
    const page = await render(address, events, analysis);
    expect(page.status()).toEqual([message]);
    expect(page.rows()).toEqual([]);
    expect(page.chart()).toEqual([]);
  });

  it('marks every death on the chart, whichever player the visitor chose', async () => {
    const page = await render(`?player=${MAGE}`, [...EVENTS, at(155, death(warlock))]);
    expect(page.summary()).toContain('. Deaths: Morthan Duskweaver at 0:55');
  });

  describe('with avoidable damage', () => {
    const ONYXIA = START.replace('3999', '1084');
    const TAIL_SWEEP = '15847,"Tail Sweep",1';
    const FLAME_BREATH = '18435,"Flame Breath",4';
    const AVOIDABLE_EVENTS = [
      ...EVENTS,
      at(152, hit(boss, warlock, {}, { amount: 70, spell: TAIL_SWEEP })),
      at(153, hit(boss, mage, {}, { amount: 900, spell: FLAME_BREATH })),
      at(153, hit(boss, warlock, {}, { amount: 800, spell: FLAME_BREATH })),
    ];
    const open = (address = '', events = AVOIDABLE_EVENTS) =>
      render(address, events, DAMAGE_TAKEN, ONYXIA);

    it('offers it before the abilities, and shows who took it', async () => {
      const page = await open();
      expect(page.options()[1]?.slice(0, 2)).toEqual(['All abilities', 'Avoidable damage']);
      await page.choose(1, 'avoidable');
      expect(page.address()).toBe('/?ability=avoidable&by=player');
      // The dragon was attacking the mage.
      expect(page.rows()).toEqual([['Morthan Duskweaver Warlock', '870']]);
      expect(page.region()).toBe('Damage taken by player, Avoidable damage');
      expect(page.note()[0]).toMatch(/^Avoidable damage is .+ blocked or resisted\.$/);
    });

    it('knows whom the dragon was attacking, even if its last attack missed', async () => {
      const dodge = at(152.5, `SWING_MISSED,${boss},${warlock},DODGE,nil`);
      const page = await open('?ability=avoidable', [
        ...AVOIDABLE_EVENTS.slice(0, -2),
        dodge,
        ...AVOIDABLE_EVENTS.slice(-2),
      ]);
      expect(page.rows()).toEqual([
        ['Ilvara Dawnwhisper Mage', '900'],
        ['Morthan Duskweaver Warlock', '70'],
      ]);
    });

    it('still tells the abilities apart', async () => {
      const page = await open('?ability=avoidable');
      await page.follow('Morthan Duskweaver');
      expect(page.address()).toBe(`/?ability=avoidable&player=${WARLOCK}&by=ability`);
      expect(page.rows()).toEqual([
        ['Flame Breath', '800'],
        ['Tail Sweep', '70'],
      ]);
      await page.follow('Tail Sweep');
      expect(page.address()).toBe(`/?ability=Tail Sweep&player=${WARLOCK}&by=source`);
    });

    it('stays with the abilities if they are the rows already', async () => {
      const page = await open('?by=ability');
      await page.choose(1, 'avoidable');
      expect(page.grouping()).toEqual(['Ability']);
      expect(page.rows()).toHaveLength(2);
    });

    it('compares players on the chart', async () => {
      const page = await open(`?ability=avoidable&compare=${MAGE},${WARLOCK}`);
      expect(page.summary()).toMatch(
        /Ilvara Dawnwhisper .+ with 0; Morthan Duskweaver .+ with 870$/,
      );
    });

    it('says so if nobody took any', async () => {
      const page = await open('?ability=avoidable', EVENTS);
      expect(page.status()).toEqual(['The raid took no avoidable damage in this try.']);
    });

    it('does not offer it for the damage that the raid did', async () => {
      const page = await open();
      await page.show(DAMAGE_DONE);
      expect(page.options()[1]).not.toContain('Avoidable damage');
    });
  });

  it('keeps the chart if there is only nothing in a part of the fight', async () => {
    const page = await render(`?player=${MAGE}&from=20&to=40`);
    expect(page.status()).toEqual(['Ilvara Dawnwhisper did no damage in this part of the fight.']);
    expect(page.rows()).toEqual([]);
    expect(page.chart()).toEqual(['Damage per second']);
  });
});
