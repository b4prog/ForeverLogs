import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PHYSICAL } from '../combat-log/school';
import {
  BOSS,
  cast,
  death,
  heal,
  hit,
  MAGE,
  meleeLanded,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { after } from '../player-analysis/testing/invented-raid';
import {
  auraOf,
  BARRIER,
  GUARD,
  MAGIC_GUARD,
  recordSurvival,
  STANCE,
} from '../survival-analysis/testing/invented-survival';
import { SurvivalView } from './survival-view';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
const UNKNOWN = { name: 'Invented Blessing', auras: [7777] };
const SLAM = { spell: '20,"Slam",1', school: PHYSICAL };

/** The mage dies twice in this try, and the log does not know why the second time. */
const EVENTS = [
  after(1, cast(mage, { health: 1000 })),
  after(1, auraOf(STANCE, 'APPLIED', mage, mage)),
  after(1, auraOf(UNKNOWN, 'APPLIED', warlock, mage)),
  after(2, auraOf(GUARD, 'APPLIED', warlock, mage)),
  after(3, auraOf(BARRIER, 'APPLIED', mage, mage)),
  after(4, hit(boss, mage, { health: 700 }, { ...SLAM, amount: 300 })),
  after(5, auraOf(GUARD, 'REMOVED', warlock, mage)),
  after(6, meleeLanded(boss, mage, { amount: 200, school: PHYSICAL }, { health: 500 })),
  after(7, heal(warlock, mage, { amount: 300, overhealing: 100 }, { health: 700 })),
  after(7.5, auraOf(BARRIER, 'REMOVED', mage, mage)),
  after(8, auraOf(MAGIC_GUARD, 'APPLIED', warlock, mage)),
  after(10, hit(boss, mage, { health: 0 }, { ...SLAM, amount: 900, overkill: 200 })),
  after(10.05, death(mage)),
  after(14, `SPELL_RESURRECT,${warlock},${mage},20484,"Rebirth",8`),
  after(20, cast(mage, { health: 300 })),
  after(25, hit(boss, mage, { health: 100 }, { amount: 200 })),
  after(40, death(mage)),
];

/** The places of the two slams in the log, which the address has for an open hit. */
const FIRST_SLAM = 7;
const DEADLY_SLAM = 15;

describe('SurvivalView', () => {
  async function render(query = '', events = EVENTS) {
    const { fight } = recordSurvival(events);

    @Component({ imports: [SurvivalView], template: '<app-survival-view [fight]="fight" />' })
    class Page {
      protected readonly fight = fight;
    }

    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '', component: Page }])] });
    const { fixture } = await RouterTestingHarness.create(`/${query}`);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const read = ({ textContent }: Element) => textContent.replace(/\s+/g, ' ').trim();
    const texts = (selector: string, parent: ParentNode = page) =>
      [...parent.querySelectorAll(selector)].map(read);
    const buttons = () => [...page.querySelectorAll<HTMLElement>('button')];
    const nameOf = (button: HTMLElement) => button.getAttribute('aria-label') ?? read(button);
    const findButton = (name: string) => {
      const button = buttons().find((element) => nameOf(element) === name);
      if (!button) {
        throw new Error(`There is no button ${name} among ${buttons().map(nameOf).join(', ')}`);
      }
      return button as HTMLButtonElement;
    };
    const board = page.querySelector<HTMLElement>('.board');
    // jsdom has no layout. Each second of the whole try has 10 pixels here.
    for (const plot of page.querySelectorAll<HTMLElement>(
      '.axis .plot, app-fight-overview .plot',
    )) {
      plot.getBoundingClientRect = () => new DOMRect(100, 0, 600, 100);
      plot.setPointerCapture = vi.fn();
    }
    if (board) {
      board.setPointerCapture = vi.fn();
    }
    const point = async (target: Element | null, type: string, x: number, buttonsDown = 1) => {
      const init = { pointerId: 1, buttons: buttonsDown, clientX: x, bubbles: true };
      target?.dispatchEvent(new PointerEvent(type, init));
      await fixture.whenStable();
    };
    return {
      page,
      texts,
      board,
      point,
      address: () => decodeURIComponent(TestBed.inject(Router).url),
      click: async (name: string) => {
        findButton(name).click();
        await fixture.whenStable();
      },
      isDisabled: (name: string) => findButton(name).disabled,
      isPressed: (name: string) => findButton(name).getAttribute('aria-pressed') === 'true',
      hasButton: (name: string) => buttons().some((button) => nameOf(button) === name),
      /** Chooses an option of the list with this label. */
      choose: async (label: string, option: string) => {
        const list = [...page.querySelectorAll('label')].find((element) =>
          read(element).startsWith(label),
        );
        const select = list?.querySelector('select');
        const wanted = [...(select?.options ?? [])].find(({ text }) => text.trim() === option);
        if (!select || !wanted) {
          throw new Error(`The list ${label} does not have ${option}`);
        }
        select.value = wanted.value;
        select.dispatchEvent(new Event('change'));
        await fixture.whenStable();
      },
      selected: (label: string) =>
        [...page.querySelectorAll('label')]
          .filter((element) => read(element).startsWith(label))
          .map((element) => element.querySelector('select')?.selectedOptions[0]?.text.trim()),
      search: async (text: string) => {
        const input = page.querySelector<HTMLInputElement>('[type=search]');
        if (input) {
          input.value = text;
          input.dispatchEvent(new Event('input'));
        }
        await fixture.whenStable();
      },
      /** Each number above the timeline, with its name and its moment. */
      metrics: () =>
        [...page.querySelectorAll('app-survival-summary dl > div')].map((metric) =>
          texts('dt, button, b, small', metric).filter((text) => text),
        ),
      /** The deaths and the returns on the axis of the timeline. */
      marks: () => texts('.axis .mark'),
      /** Each group of rows, with the names of its rows. */
      sections: () =>
        [...page.querySelectorAll('app-survival-timeline section')].map((section) => [
          ...texts('h4', section),
          ...texts('.name button, .name .text', section),
        ]),
      charts: () => texts('app-track-chart b'),
      /** What the timeline shows now, as the overview of the fight says it. */
      overview: () => page.querySelector('app-fight-overview .plot')?.getAttribute('aria-label'),
      /** What the pointer reads, without what is hidden. */
      readings: () => texts('app-reading-label:not([hidden])'),
      inspector: () => {
        const inspector = page.querySelector('app-hit-inspector');
        return inspector
          ? {
              title: texts('h3', inspector)[0],
              status: texts('[role=status]', inspector)[0],
              facts: Object.fromEntries(
                [...inspector.querySelectorAll('dl > div')].map((fact) =>
                  texts('dt, dd', fact),
                ) as [string, string][],
              ),
              /** What counts as protection, and then the groups of everything else. */
              protections: [...inspector.querySelectorAll('aside > app-effect-list li')].map(read),
              groups: [...inspector.querySelectorAll('details')].map((group) => [
                ...texts('summary', group),
                ...texts('b', group),
              ]),
              replay: inspector.querySelector('a')?.getAttribute('href'),
            }
          : undefined;
      },
      /** The title of the list of events, and its rows. */
      moments: () => [
        ...texts('#moments-title'),
        ...[...page.querySelectorAll('app-moment-list tbody tr')].map((row) => read(row)),
      ],
      strikes: () =>
        [...page.querySelectorAll('app-strike-table tbody tr')].map((row) => texts('td', row)),
      counts: () =>
        Object.fromEntries(
          [...page.querySelectorAll('app-strike-table dl > div')].map((count) =>
            texts('dt, dd', count),
          ) as [string, string][],
        ),
      spells: () => texts('app-spell-table tbody td:nth-child(2)'),
      notes: () => texts('app-survival-view > p, app-survival-view section > p'),
    };
  }

  describe('the player', () => {
    const BLOWS = Array.from({ length: 12 }, (_, index) =>
      after(10 + index, meleeLanded(boss, warlock, { school: PHYSICAL })),
    );

    it('is the tank if the visitor chose nobody', async () => {
      const { selected, metrics, page } = await render('', [...EVENTS, ...BLOWS]);
      expect(selected('Player')).toEqual(['Morthan Duskweaver']);
      expect(metrics()[0]).toEqual(['Deaths in this try', 'None']);
      expect(page.querySelector('app-link-group a')?.textContent).toContain('Morthan Duskweaver');
    });

    it('is always the one in the address, whoever the tank is', async () => {
      const { selected, address } = await render(`?player=${MAGE}`, [...EVENTS, ...BLOWS]);
      expect(selected('Player')).toEqual(['Ilvara Dawnwhisper']);
      expect(address()).toBe(`/?player=${MAGE}`);
    });

    it('does not become somebody else if the player was not in this try', async () => {
      const { texts, choose, metrics } = await render('?player=Player-5001-0000000F');
      expect(texts('p')).toEqual([
        'This player was not in this try. Choose somebody else, or go to another try.',
      ]);
      await choose('Player', 'Ilvara Dawnwhisper');
      expect(metrics()).toHaveLength(4);
    });

    it('can change without losing the filters, but not with the open hit of another one', async () => {
      const query = `?player=${MAGE}&ability=Slam&hit=7&death=0&window=5`;
      const { choose, address } = await render(query);
      await choose('Player', 'Morthan Duskweaver');
      expect(address()).toBe(`/?player=${WARLOCK}&ability=Slam&window=5`);
    });

    it('can be somebody whom nothing attacked', async () => {
      const { texts, metrics, charts } = await render(`?player=${WARLOCK}`, []);
      expect(texts('p')).toEqual(
        expect.arrayContaining([
          'The log has no attack on this player.',
          'The log shows nothing that counts as protection of this player.',
        ]),
      );
      expect(metrics().map(([, value]) => value)).toEqual(['None', 'Unknown', 'None', 'None']);
      expect(charts()).toEqual(['Health', 'Damage taken', 'Healing received'].slice(0, 2));
    });
  });

  describe('the summary', () => {
    it('has the most important numbers, and each leads to its moment', async () => {
      const { metrics, click, overview, inspector } = await render(`?player=${MAGE}&from=30`);
      expect(metrics()).toEqual([
        ['Deaths in this try', '2'],
        ['Lowest health while alive', '100', '10.0% at 0:25'],
        ['Largest hit', '900', 'Slam at 0:10'],
        ['Most damage in 3 seconds', '900', 'at 0:10'],
      ]);
      await click('900');
      expect(overview()).toContain('The timeline shows 0:00 to 0:30');
      expect(inspector()?.title).toBe('Slam');
      await click('2');
      expect(overview()).toContain('The timeline shows 0:00 to 0:14');
    });

    it('tells which attacks it is about, but never hides a death', async () => {
      const { metrics, marks } = await render(`?player=${MAGE}&ability=Melee`);
      expect(metrics()).toEqual([
        ['Deaths in this try', '2'],
        ['Lowest health while alive', '100', '10.0% at 0:25'],
        ['Largest hit of Melee', '200', 'Melee at 0:06'],
        ['Most damage in 3 seconds of Melee', '200', 'at 0:06'],
      ]);
      expect(marks()).toEqual(['Death 1', 'Death 2', 'Alive again']);
    });

    it('says that nobody died, and that the health is unknown', async () => {
      const { metrics, hasButton, texts } = await render(`?player=${MAGE}`, [
        after(5, `SWING_MISSED,${boss},${mage},DODGE,nil`),
      ]);
      expect(metrics().slice(0, 2)).toEqual([
        ['Deaths in this try', 'None'],
        ['Lowest health while alive', 'Unknown', 'not in the log'],
      ]);
      expect(hasButton('Next death')).toBe(false);
      expect(texts('.axis .mark')).toEqual([]);
    });
  });

  describe('a death', () => {
    it('opens the seconds around it, with the hit that killed and all events in order', async () => {
      const { click, address, moments, inspector, isPressed } = await render(`?player=${MAGE}`);
      await click('Death 1 at 0:10');
      expect(address()).toBe(`/?player=${MAGE}&death=0&hit=${DEADLY_SLAM.toString()}&to=14`);
      expect(isPressed('Death 1 at 0:10')).toBe(true);
      expect(inspector()?.status).toBe('0:10.000, 900 damage, no protection seen');
      const [title, ...rows] = moments();
      expect(title).toBe('The last seconds before the death at 0:10, and what followed');
      expect(
        rows.map((row) => row.replace(/^(\d:\d\d\.\d{3}) (.*?) (from|by|offered).*$/, '$1 $2')),
      ).toEqual([
        '0:01.000 Stance of Stone',
        '0:02.000 Guard of Ash',
        '0:03.000 Barrier of Mist',
        '0:04.000 Slam',
        '0:05.000 Guard of Ash',
        '0:06.000 Melee',
        '0:07.000 Heal',
        '0:07.500 Barrier of Mist',
        '0:08.000 Guard of Runes',
        '0:10.000 Slam',
        '0:10.050 Death',
        '0:14.000 Rebirth',
      ]);
    });

    it('is there without a killing blow, whose cause stays unknown', async () => {
      const { click, moments, inspector, overview } = await render(`?player=${MAGE}`);
      await click('Death 2 at 0:40');
      expect(overview()).toContain('The timeline shows 0:30 to 0:43');
      expect(moments()).toEqual([
        'The last seconds before the death at 0:40, and what followed',
        '0:40.000 Death unknown cause',
      ]);
      expect(inspector()).toBeUndefined();
    });

    it('follows on the one before with the buttons', async () => {
      const { click, isDisabled, address } = await render(`?player=${MAGE}`);
      expect(isDisabled('Previous death')).toBe(true);
      await click('Next death');
      await click('Next death');
      expect(address()).toBe(`/?player=${MAGE}&death=1&to=43&from=30`);
      expect(isDisabled('Next death')).toBe(true);
      await click('Previous death');
      expect(address()).toContain('death=0');
    });

    it('stays in the overview of the fight while the timeline shows another part', async () => {
      const { marks, overview, page } = await render(`?player=${MAGE}&from=50`);
      expect(marks()).toEqual([]);
      expect(overview()).toBe('Whole fight. Deaths at 0:10, 0:40. The timeline shows 0:50 to 1:00');
      expect(page.querySelectorAll('app-fight-overview .death')).toHaveLength(2);
    });
  });

  describe('a hit', () => {
    it('has both protections at once, with who gave them', async () => {
      const { inspector } = await render(`?player=${MAGE}&hit=${FIRST_SLAM.toString()}`);
      expect(inspector()).toMatchObject({
        title: 'Slam',
        status: '0:04.000, 300 damage, covered',
        facts: {
          ...{ From: 'Frost Warden', 'Spell ID': '20', School: 'physical', Damage: '300' },
          ...{ 'Health before': '1,000', 'Health after': '700 of 1,000 (70.0%)' },
        },
        protections: [
          'Guard of Ash 30% less damage taken from Morthan Duskweaver, 0:02.000 to 0:05.000. From the data of the game, in no log yet',
          'Barrier of Mist 50% less damage taken from Ilvara Dawnwhisper, 0:03.000 to 0:07.500. Confirmed in logs',
        ],
        groups: [
          ['Lasting effects against it (1)', 'Stance of Stone'],
          ['Not in the catalog of the site (1)', 'Invented Blessing'],
        ],
      });
    });

    it('does not count what only works against magic', async () => {
      const { inspector } = await render(`?player=${MAGE}&hit=${DEADLY_SLAM.toString()}`);
      expect(inspector()?.protections).toEqual([]);
      expect(inspector()?.groups[1]).toEqual(['Active, but not against it (1)', 'Guard of Runes']);
    });

    it('leads to its moment in the replay, without what only this view needs', async () => {
      const { inspector } = await render(
        `?player=${MAGE}&hit=${FIRST_SLAM.toString()}&pin=7777&window=5&from=2`,
      );
      expect(inspector()?.replay).toBe(`/?player=${MAGE}&from=2&show=replay&at=4`);
    });

    it('opens from the list of events, and closes again', async () => {
      const { click, inspector, address } = await render(`?player=${MAGE}`);
      await click('0:06.000');
      expect(inspector()?.title).toBe('Melee');
      await click('Close');
      expect(inspector()).toBeUndefined();
      expect(address()).toBe(`/?player=${MAGE}`);
    });

    it('follows on the one before with the buttons, and comes into the middle', async () => {
      const { click, inspector, overview, isDisabled } = await render(`?player=${MAGE}&to=6`);
      await click('Next hit');
      expect(inspector()?.status).toMatch(/^0:04/);
      expect(isDisabled('Previous hit')).toBe(true);
      await click('Next hit');
      await click('Next hit');
      expect(inspector()?.status).toMatch(/^0:10/);
      expect(overview()).toContain('The timeline shows 0:07 to 0:13');
    });
  });

  describe('an ability', () => {
    it('stands out everywhere, and has a table with all of its hits', async () => {
      const { click, address, strikes, counts, page } = await render(`?player=${MAGE}`);
      await click('Slam');
      expect(address()).toBe(`/?player=${MAGE}&mark=Slam`);
      expect(counts()).toMatchObject({
        ...{ Times: '2', Covered: '1', 'No protection seen': '1', 'Not clear': '0' },
        'Share of its damage while covered': '25.0% of 1,200',
      });
      expect(strikes()).toEqual([
        [
          ...['0:04.000', '300 damage', '1,000 → 700', 'Covered'],
          'Guard of Ash from Morthan Duskweaver; Barrier of Mist from Ilvara Dawnwhisper',
        ],
        ['0:10.000', '900 damage', '700 → 0', 'No protection seen', ''],
      ]);
      // The others stay in sight.
      expect(page.querySelectorAll('app-track-row.faded').length).toBeGreaterThan(0);
      await click('Slam');
      expect(address()).toBe(`/?player=${MAGE}`);
    });

    it('only has the first 50 hits in its table, and says where the others are', async () => {
      const hits = Array.from({ length: 53 }, (_, index) => after(5 + index / 2, hit(boss, mage)));
      const { strikes, texts } = await render(`?player=${MAGE}&mark=Frostbolt`, hits);
      expect(strikes()).toHaveLength(50);
      expect(texts('app-strike-table p')).toEqual(['The 3 later ones are on the timeline.']);
    });

    it('brings a hit of its table into the middle of the timeline', async () => {
      const { page, overview, inspector } = await render(`?player=${MAGE}&mark=Slam&to=6`);
      page.querySelectorAll<HTMLElement>('app-strike-table button')[1]?.click();
      await vi.waitFor(() => {
        expect(inspector()?.status).toMatch(/^0:10/);
      });
      expect(overview()).toContain('The timeline shows 0:07 to 0:13');
    });

    it('can be the only one that the timeline shows, without changing the health', async () => {
      const { choose, sections, metrics, texts, address } = await render(`?player=${MAGE}`);
      const health = texts('app-track-chart')[0];
      await choose('Ability', 'Slam');
      expect(address()).toBe(`/?player=${MAGE}&ability=Slam`);
      expect(sections().find(([name]) => name === 'Enemy abilities')).toEqual([
        ...['Enemy abilities', 'Slam'],
      ]);
      expect(metrics()[1]).toEqual(['Lowest health while alive', '100', '10.0% at 0:25']);
      expect(texts('app-track-chart')[0]).toBe(health);
    });
  });

  describe('the rows', () => {
    it('have a group for each kind of protection, and everything else on demand', async () => {
      const { sections, click, hasButton } = await render(`?player=${MAGE}`);
      expect(sections()).toEqual([
        ['Enemy abilities', 'Slam', 'Melee', 'Frostbolt'],
        ['Personal', 'Barrier of Mist'],
        ['From other players', 'Guard of Ash', 'Guard of Runes'],
        ['Lasting effects'],
        ['Heals by spell and healer'],
      ]);
      await click('Show 1 not counted as protection');
      expect(sections()[3]).toEqual(['Lasting effects', 'Stance of Stone']);
      await click('Hide 1 not counted as protection');
      expect(sections()[3]).toEqual(['Lasting effects']);
      expect(hasButton('Show 1')).toBe(true);
    });

    it('tell those who do not see them what they show', async () => {
      const { page } = await render(`?player=${MAGE}`);
      const labels = [...page.querySelectorAll('app-track-row .strip')].map((strip) =>
        strip.getAttribute('aria-label'),
      );
      expect(labels).toEqual(
        expect.arrayContaining([
          'Protection at each hit: Covered 2, Not clear 0, No protection seen 2, Avoided 0',
          'Slam: 0:04 300 damage, 0:10 900 damage, 200 overkill',
          'Guard of Ash: 0:02 to 0:05',
        ]),
      );
    });

    it('only have the worst abilities at first', async () => {
      const abilities = Array.from({ length: 7 }, (_, index) =>
        after(
          5 + index,
          hit(boss, mage, {}, { spell: `${(30 + index).toString()},"Hit ${index.toString()}",1` }),
        ),
      );
      const { sections, click } = await render(`?player=${MAGE}`, abilities);
      expect(sections()[0]).toHaveLength(6);
      await click('Show 2 more');
      expect(sections()[0]).toHaveLength(8);
    });
  });

  describe('a pin', () => {
    it('keeps an effect in sight that the site does not know, without calling it protection', async () => {
      const { search, spells, click, address, sections, counts, page } = await render(
        `?player=${MAGE}&mark=Slam`,
      );
      expect(spells().some((name) => name.startsWith('Invented'))).toBe(false);
      const before = counts();
      await search('invented');
      expect(spells()).toEqual(['Invented Blessing ID 7777']);
      await click('Pin Invented Blessing, ID 7777');
      expect(address()).toBe(`/?player=${MAGE}&mark=Slam&pin=7777`);
      expect(sections()[0]).toEqual(['Pinned, no proof of protection', 'Invented Blessing']);
      expect(page.querySelector('app-track-row .pinned')).not.toBeNull();
      expect(counts()).toEqual(before);
      await click('Unpin Invented Blessing, ID 7777');
      expect(address()).toBe(`/?player=${MAGE}&mark=Slam`);
    });

    it('stays for the next try, even if this one does not have the spell', async () => {
      const { sections, click, hasButton } = await render(`?player=${MAGE}&pin=4242&pin=x`);
      expect(sections()[0]).toEqual(['Pinned, no proof of protection', 'Spell 4242']);
      await click('Unpin Spell 4242, ID 4242');
      expect(sections()[0]?.[0]).toBe('Enemy abilities');
      // The button stays, with the focus and for those who did not mean to do that.
      expect(hasButton('Pin Spell 4242, ID 4242')).toBe(true);
    });

    it('tells how many spells a search finds', async () => {
      const { search, texts } = await render(`?player=${MAGE}`);
      const note = () => texts('app-spell-table [role=status]')[0];
      expect(note()).toContain('A search also finds all other spells');
      await search('guard');
      expect(note()).toBe('2 spells found');
      await search('slam');
      expect(note()).toBe('1 spell found');
      await search('nothing');
      expect(note()).toBe('0 spells found');
    });
  });

  describe('the toolbar', () => {
    it('zooms, moves and goes back to the whole fight', async () => {
      const { click, overview, isDisabled } = await render(`?player=${MAGE}`);
      const shown = () => overview()?.split('shows ')[1];
      expect([isDisabled('Zoom out'), isDisabled('Earlier'), isDisabled('Later')]).toEqual([
        ...[true, true, true],
      ]);
      await click('Zoom in');
      expect(shown()).toBe('0:15 to 0:45');
      await click('Later');
      expect(shown()).toBe('0:30 to 1:00');
      expect(isDisabled('Later')).toBe(true);
      await click('Earlier');
      await click('Zoom out');
      expect(shown()).toBe('0:00 to 1:00');
      await click('Zoom in');
      await click('Whole fight');
      expect(shown()).toBe('0:00 to 1:00');
    });

    it('keeps an open hit in sight when it zooms', async () => {
      const { click, overview } = await render(`?player=${MAGE}&hit=${DEADLY_SLAM.toString()}`);
      await click('Zoom in');
      await click('Zoom in');
      expect(overview()).toContain('The timeline shows 0:03 to 0:18');
    });

    it('chooses the time window of the damage, which starts with 3 seconds', async () => {
      const { selected, choose, address, texts } = await render(`?player=${MAGE}`);
      const keys = () => texts('app-track-chart .key').filter((key) => key.startsWith('Per'));
      expect(selected('Damage per second')).toEqual(['Per second over 3 s']);
      expect(keys()).toEqual(['Per second, last 3 s']);
      await choose('Damage per second', 'Per second over 0.5 s');
      expect(keys()).toEqual(['Per second, last 0.5 s']);
      expect(address()).toBe(`/?player=${MAGE}&window=0.5`);
      await choose('Damage per second', 'No damage per second');
      expect(keys()).toEqual([]);
      await choose('Damage per second', 'Per second over 3 s');
      expect(address()).toBe(`/?player=${MAGE}`);
    });

    it('shows the health in points, in percent or not at all', async () => {
      const { choose, address, charts, texts } = await render(`?player=${MAGE}`);
      const ticks = () => texts('app-track-chart:first-of-type .tick span');
      expect(ticks()).toEqual(['0', '500', '1,000']);
      await choose('Health', 'Health in percent');
      expect(ticks()).toEqual(['0%', '50%', '100%']);
      expect(address()).toBe(`/?player=${MAGE}&health=percent`);
      await choose('Health', 'No health');
      expect(charts()).toEqual(['Damage taken', 'Healing received']);
    });

    it('leaves out the shields on demand', async () => {
      const shielded = [
        after(2, cast(mage, { health: 500, absorb: 200 })),
        after(4, cast(mage, { health: 500 })),
      ];
      const { texts, page, address } = await render(`?player=${MAGE}`, shielded);
      expect(texts('app-track-chart .key')).toContain('Left in shields');
      page.querySelector<HTMLInputElement>('app-timeline-toolbar [type=checkbox]')?.click();
      await vi.waitFor(() => {
        expect(address()).toBe(`/?player=${MAGE}&shields=no`);
      });
      expect(texts('app-track-chart .key')).not.toContain('Left in shields');
    });

    it('only shows the attacks of an enemy on demand, and says so', async () => {
      const { choose, metrics, marks } = await render(`?player=${MAGE}`);
      await choose('Attacks of', 'Frost Warden');
      expect(metrics()[2]?.[0]).toBe('Largest hit of Frost Warden');
      expect(marks()).toHaveLength(3);
    });
  });

  describe('the pointer', () => {
    it('reads all rows of the charts at the same time', async () => {
      const { point, board, readings } = await render(`?player=${MAGE}`);
      // This is at 6.5 seconds, and what is less than a second away is near enough.
      await point(board, 'pointermove', 165, 0);
      expect(readings()).toEqual([
        '500 of 1,000 (50.0%)',
        '0:06.000 Melee, 200 damage · 167 per second',
        '0:07.000 Heal from Morthan Duskweaver, 200 healed, 100 overhealing',
      ]);
      await point(board, 'pointerleave', 90, 0);
      expect(readings()).toEqual([]);
    });

    it('reads the row under it, and only opens hits of that ability', async () => {
      const { point, board, page, readings, inspector } = await render(`?player=${MAGE}`);
      const rows = [...page.querySelectorAll('app-track-row')];
      const slam = rows.find((row) => row.textContent.includes('Slam')) ?? null;
      await point(slam, 'pointerenter', 135, 0);
      await point(board, 'pointermove', 135, 0);
      expect(readings()).toContain('0:04.000 300 damage, from Frost Warden');
      await point(board, 'pointerdown', 135);
      await point(board, 'pointerup', 135, 0);
      expect(inspector()?.status).toMatch(/^0:04/);
    });

    it('opens the nearest hit with a click, and nothing far away from any', async () => {
      const { point, board, inspector, overview } = await render(`?player=${MAGE}`);
      await point(board, 'pointerdown', 600);
      await point(board, 'pointerup', 600, 0);
      expect(inspector()).toBeUndefined();
      await point(board, 'pointerdown', 203);
      await point(board, 'pointerup', 203, 0);
      expect(inspector()?.status).toMatch(/^0:10/);
      // The timeline stays where it is, because the visitor already looks at the right place.
      expect(overview()).toContain('The timeline shows 0:00 to 1:00');
    });

    it('chooses a part of the fight with a drag', async () => {
      const { point, board, overview, page } = await render(`?player=${MAGE}`);
      await point(board, 'pointerdown', 200);
      await point(board, 'pointermove', 350);
      expect(page.querySelector('.lines .drag')).not.toBeNull();
      await point(board, 'pointerup', 350, 0);
      expect(overview()).toContain('The timeline shows 0:10 to 0:25');
    });

    it('does not start a drag next to the plot', async () => {
      const { point, board, overview } = await render(`?player=${MAGE}`);
      await point(board, 'pointerdown', 50);
      await point(board, 'pointermove', 350);
      await point(board, 'pointerup', 350, 0);
      expect(overview()).toContain('The timeline shows 0:00 to 1:00');
    });

    it('also chooses a part in the overview', async () => {
      const { point, overview, page } = await render(`?player=${MAGE}`);
      const plot = page.querySelector('app-fight-overview .plot');
      await point(plot, 'pointerdown', 300);
      await point(plot, 'pointermove', 500);
      await point(plot, 'pointerup', 500, 0);
      expect(overview()).toContain('The timeline shows 0:20 to 0:40');
    });
  });

  describe('the list of events', () => {
    it('has the effects that the site does not know on demand', async () => {
      const { page, moments } = await render(`?player=${MAGE}&to=3`);
      expect(moments().join()).not.toContain('Invented Blessing');
      page.querySelector<HTMLInputElement>('app-moment-list [type=checkbox]')?.click();
      await vi.waitFor(() => {
        expect(moments().join()).toContain('Invented Blessing');
      });
      expect(moments()[0]).toBe('Everything from 0:00 to 0:03');
    });

    it('only has the first events of a long time, until the visitor wants more', async () => {
      const hits = Array.from({ length: 50 }, (_, index) => after(5 + index / 2, hit(boss, mage)));
      const { moments, click } = await render(`?player=${MAGE}`, hits);
      expect(moments()).toHaveLength(1 + 30);
      await click('Show more of the 20 others');
      expect(moments()).toHaveLength(1 + 50);
    });

    it('says so if there is nothing', async () => {
      const { texts } = await render(`?player=${MAGE}&from=50`);
      expect(texts('app-moment-list [role=status]')).toEqual([
        'The log has nothing about this time.',
      ]);
    });
  });
});
