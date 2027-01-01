import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  at,
  BOSS,
  cast,
  combatantInfo,
  death,
  heal,
  hit,
  instakill,
  KILL,
  MAGE,
  meleeLanded,
  NOBODY,
  START,
  state,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { DeathList } from './death-list';
import { goBack } from './testing/go-back';

describe('DeathList', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  const FROSTBOLT = { amount: 990, resisted: 110 };

  /** What happens in a kill that takes 60 seconds. */
  const EVENTS = [
    at(100, combatantInfo(MAGE, 1482)),
    at(100, combatantInfo(WARLOCK, 1490)),
    at(108, cast(mage, { health: 1000 })),
    at(110, meleeLanded(boss, mage, { amount: 500, absorbed: 100, blocked: 30 }, { health: 500 })),
    at(112.5, heal(warlock, mage, { amount: 300, overhealing: 60 }, { health: 740 })),
    at(114, `SPELL_MISSED,${boss},${mage},10,"Blizzard",16,ABSORB,nil,200,200,nil,ST`),
    at(115, hit(boss, mage, { health: 0 }, { ...FROSTBOLT, overkill: 250, critical: true })),
    at(115.02, death(mage)),
    at(130, cast(warlock, { health: 640 })),
    at(131, instakill(warlock, warlock)),
    at(131, death(warlock)),
    at(140, cast(mage, { health: 450 })),
    at(142, cast(mage, { health: 420 })),
    at(145, death(mage)),
  ];

  async function render(address = '', events = EVENTS) {
    const { fight } = readFight(at(100, START), ...events, at(160, KILL));

    @Component({
      imports: [DeathList],
      template: '<app-death-list [fight]="fight" />',
    })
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
    const buttons = () => [...page.querySelectorAll<HTMLElement>('li button')];
    return {
      heading: () => texts(page, 'h2'),
      address: () => TestBed.inject(Router).url,
      /** The time, the player and the cause of each death. */
      deaths: () => [...page.querySelectorAll('.death')].map((row) => texts(row, ':scope > span')),
      /** The positions of the open deaths in the list. */
      opened: () =>
        buttons().flatMap((button, index) =>
          button.getAttribute('aria-expanded') === 'true' ? index : [],
        ),
      descriptions: () =>
        buttons().map((button) =>
          (button.getAttribute('aria-describedby') ?? '')
            .split(' ')
            .flatMap((id) => texts(page, `#${id}`)),
        ),
      labels: () =>
        [...page.querySelectorAll('table')].map((table) => table.getAttribute('aria-label')),
      titles: () => texts(page, 'thead th'),
      recap: () => [...page.querySelectorAll('tbody tr')].map((row) => texts(row, 'td')),
      trends: () =>
        [...page.querySelectorAll('.change')].map(({ classList }) => [...classList].slice(1)),
      bars: () =>
        [...page.querySelectorAll('.bar')].map((bar) =>
          [...bar.querySelectorAll('span')].map(({ style, className }) =>
            `${style.width} ${className}`.trim(),
          ),
        ),
      /** How many spells have an icon, or the sign of those that have none. */
      icons: () => page.querySelectorAll('app-spell-icon').length,
      classIcons: () => page.querySelectorAll('.player app-class-icon').length,
      note: () => texts(page, 'app-death-recap p:not(:has(a))'),
      links: () =>
        [...page.querySelectorAll('app-death-recap a')].map((link) => [
          link.textContent.trim(),
          link.getAttribute('href'),
        ]),
      range: () => texts(page, '.range'),
      status: () => texts(page, '[role=status]'),
      players: () => texts(page, 'option'),
      chosen: () => page.querySelector('select')?.selectedOptions[0]?.textContent.trim(),
      colors: () =>
        [...page.querySelectorAll<HTMLElement>('.mark')].map(({ style }) => style.background),
      focused: () => document.activeElement?.getAttribute('aria-label'),
      toggle: async (position: number) => {
        buttons()[position]?.click();
        await fixture.whenStable();
      },
      choose: async (player: string) => {
        const select = page.querySelector('select');
        if (select) {
          select.value = player;
          select.dispatchEvent(new Event('change'));
        }
        await fixture.whenStable();
      },
      showWholeFight: async () => {
        page.querySelector<HTMLElement>('.range button')?.click();
        await fixture.whenStable();
      },
      goBack: async () => {
        await goBack();
        await fixture.whenStable();
      },
    };
  }

  it('has an icon for the cause of each death, and for each line of an open one', async () => {
    const { icons, deaths, recap, toggle } = await render();
    expect(icons()).toBe(deaths().length);
    await toggle(0);
    expect(icons()).toBe(deaths().length + recap().length);
  });

  it('has the icon of the class of each player who died', async () => {
    const { classIcons, deaths } = await render();
    expect(classIcons()).toBe(deaths().length);
  });

  it('lists who died, when and of what', async () => {
    const page = await render();
    expect(page.heading()).toEqual(['Deaths']);
    expect(page.deaths()).toEqual([
      ['0:15', 'Ilvara Dawnwhisper Mage', 'Frostbolt from Frost Warden 990 damage at 74.0% health'],
      [
        '0:31',
        'Morthan Duskweaver Warlock',
        'Divine Intervention from Morthan Duskweaver Killed instantly at 64.0% health',
      ],
      ['0:45', 'Ilvara Dawnwhisper Mage', 'Unknown cause 420 damage at 42.0% health'],
    ]);
    expect(page.colors()).toEqual(['var(--mage)', 'var(--warlock)', 'var(--mage)']);
    expect(page.status()).toEqual(['']);
    expect(page.recap()).toEqual([]);
  });

  it('describes each button with the time and the cause of the death', async () => {
    const page = await render();
    expect(page.descriptions()[0]).toEqual([
      '0:15',
      'Frostbolt from Frost Warden 990 damage at 74.0% health',
    ]);
    expect(page.descriptions()).toHaveLength(3);
  });

  it('shows what led to a death', async () => {
    const page = await render();
    await page.toggle(0);
    expect(page.labels()).toEqual(['The last 10 seconds of Ilvara Dawnwhisper']);
    expect(page.titles()).toEqual(['Before death', 'Ability', 'Change', 'Health']);
    expect(page.recap()).toEqual([
      ['5.0 s', 'Melee from Frost Warden 100 absorbed, 30 blocked', '−500', '500 50.0%'],
      ['2.5 s', 'Heal from Morthan Duskweaver 60 overhealing', '+240', '740 74.0%'],
      ['1.0 s', 'Blizzard from Frost Warden 200 absorbed', '0', '740 74.0%'],
      [
        '0.0 s',
        'Frostbolt from Frost Warden critical, 110 resisted, 250 overkill',
        '−740',
        '0 0.0%',
      ],
    ]);
    expect(page.trends()).toEqual([['loss'], ['gain'], [], ['loss']]);
    expect(page.bars()).toEqual([
      ['50%', '50% loss'],
      ['50%', '24% gain'],
      ['74%', '0%'],
      ['0%', '74% loss'],
    ]);
    expect(page.note()).toEqual([]);
  });

  it('shows what the log does not explain, and what that can be', async () => {
    const page = await render('?death=2');
    expect(page.recap()).toEqual([
      ['3.0 s', 'Unknown', '−30', '420 42.0%'],
      ['0.0 s', 'Unknown', '−420', '0 0.0%'],
    ]);
    expect(page.note()).toEqual([expect.stringContaining('It can be a deadly fall')]);
  });

  it('has links to what protected the player, and to the last 10 seconds in the replay', async () => {
    const page = await render('?by=player&from=5&death=0&death=1');
    expect(page.links()).toEqual([
      // The log has the hit that killed the mage, so this link opens it. The warlock died without one.
      [
        'See what protected the player',
        `/?from=5&death=0&show=survivability&player=${MAGE}&hit=7&to=19`,
      ],
      ['Watch it in the replay', `/?from=5&show=replay&player=${MAGE}&at=5.02`],
      [
        'See what protected the player',
        `/?from=21&death=1&show=survivability&player=${WARLOCK}&to=34`,
      ],
      ['Watch it in the replay', `/?from=5&show=replay&player=${WARLOCK}&at=21`],
    ]);
  });

  it('has links to the pull for a death that comes sooner', async () => {
    const page = await render('?death=0', [at(101, cast(mage)), at(104, death(mage))]);
    expect(page.links()).toEqual([
      ['See what protected the player', `/?death=0&show=survivability&player=${MAGE}&to=7`],
      ['Watch it in the replay', `/?show=replay&player=${MAGE}&at=0`],
    ]);
  });

  it('keeps the open deaths in the address, but not as a step for the back button', async () => {
    const page = await render();
    await page.choose(MAGE);
    await page.toggle(1);
    await page.toggle(0);
    expect(page.address()).toBe(`/?player=${MAGE}&death=2&death=0`);
    expect(page.opened()).toEqual([0, 1]);
    await page.toggle(1);
    expect(page.address()).toBe(`/?player=${MAGE}&death=0`);
    expect(page.opened()).toEqual([0]);
    await page.goBack();
    expect(page.address()).toBe('/');
    expect(page.opened()).toEqual([]);
  });

  it('opens the deaths that the address has', async () => {
    const page = await render('?death=1&death=0&death=7&death=x');
    expect(page.opened()).toEqual([0, 1]);
    expect(page.labels()).toEqual([
      'The last 10 seconds of Ilvara Dawnwhisper',
      'The last 10 seconds of Morthan Duskweaver',
    ]);
  });

  it('shows the deaths of one player, or of all of them again', async () => {
    const page = await render('?by=player&death=2');
    expect(page.players()).toEqual(['All players', 'Ilvara Dawnwhisper', 'Morthan Duskweaver']);
    expect(page.chosen()).toBe('All players');
    await page.choose(WARLOCK);
    expect(page.address()).toBe(`/?death=2&player=${WARLOCK}`);
    expect(page.chosen()).toBe('Morthan Duskweaver');
    expect(page.opened()).toEqual([]);
    expect(page.deaths()).toEqual([['0:31', 'Morthan Duskweaver Warlock', expect.any(String)]]);
    await page.choose('');
    expect(page.address()).toBe('/?death=2');
    expect(page.deaths()).toHaveLength(3);
    expect(page.opened()).toEqual([2]);
  });

  it('only shows the deaths in the part of the fight that the visitor chose before', async () => {
    const page = await render('?from=15&to=45');
    expect(page.range()).toEqual(['0:15 to 0:45 Show whole fight']);
    expect(page.deaths()).toHaveLength(2);
    await page.choose(MAGE);
    await page.showWholeFight();
    expect(page.address()).toBe(`/?player=${MAGE}`);
    expect(page.range()).toEqual([]);
    expect(page.deaths()).toHaveLength(2);
    expect(page.focused()).toBe('Deaths');
    // That click is no step for the back button, which undoes the choice of the player.
    await page.goBack();
    expect(page.address()).toBe('/?from=15&to=45');
  });

  it('tells apart a player at full health', async () => {
    const page = await render('', [
      at(110, hit(boss, mage, { health: 0 }, { amount: 5400, overkill: 4400 })),
      at(110, death(mage)),
    ]);
    expect(page.deaths()).toEqual([
      ['0:10', 'Ilvara Dawnwhisper', 'Frostbolt from Frost Warden 5,400 damage at full health'],
    ]);
  });

  it('does not invent who did it, or how much health there was', async () => {
    const lava = 'Lava,400,400,-1,4,0,0,0,nil,nil,nil';
    const attack = `SPELL_MISSED,${boss},${warlock},10,"Blizzard",16,ABSORB,nil,200,200,nil,ST`;
    const page = await render('?death=1', [
      at(110, `ENVIRONMENTAL_DAMAGE,${NOBODY},${mage},${state(mage, { health: 0 })},${lava}`),
      at(110, death(mage)),
      at(111, attack),
      at(112, death(warlock)),
    ]);
    expect(page.deaths()).toEqual([
      ['0:10', 'Ilvara Dawnwhisper', 'Lava 400 damage at 40.0% health'],
      ['0:12', 'Morthan Duskweaver', 'Unknown cause'],
    ]);
    expect(page.recap()).toEqual([
      ['1.0 s', 'Blizzard from Frost Warden 200 absorbed', '0', ''],
      ['0.0 s', 'Unknown', '', ''],
    ]);
  });

  it.each([
    [
      `?player=${WARLOCK}&from=20&to=30`,
      'Morthan Duskweaver did not die in this part of the fight.',
    ],
    ['?from=20&to=30', 'Nobody died in this part of the fight.'],
  ])('says so if there is no death for "%s"', async (address, message) => {
    const page = await render(address);
    expect(page.status()).toEqual([message]);
    expect(page.deaths()).toEqual([]);
    expect(page.players()).toHaveLength(3);
  });

  it('says so if a player did not die', async () => {
    const page = await render(`?player=${WARLOCK}`, [
      at(110, hit(boss, mage, { health: 0 })),
      at(110, death(mage)),
      at(120, cast(warlock)),
    ]);
    expect(page.chosen()).toBe('Morthan Duskweaver');
    expect(page.status()).toEqual(['Morthan Duskweaver did not die in this try.']);
  });

  it('has nothing to choose if nobody died', async () => {
    const page = await render(`?player=${MAGE}&from=20&to=30`, EVENTS.slice(0, 6));
    expect(page.status()).toEqual(['Nobody died in this try.']);
    expect(page.players()).toEqual([]);
    expect(page.range()).toEqual([]);
  });
});
