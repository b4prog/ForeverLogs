import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { routes } from '../app.routes';
import { packFight } from '../combat-log/pack-fight';
import {
  at,
  aura,
  BOSS,
  cast,
  death,
  hit,
  KILL,
  MAGE,
  START,
  time,
  unit,
  WIPE,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { formatStart } from '../library/describe-log';
import { saveLog } from '../library/log-database';
import { summarize } from '../library/stored-log';
import { DAMAGE_TAKEN } from './analysis';
import { FightPage } from './fight-page';

/** The heading of the view. The page also has one in the dialog that shares the try. */
const HEADING = 'h2:not(dialog *)';

/** What the page shows: the try, the view, its total, and whether the visitor can use it. */
function readPage(page: HTMLElement): string {
  const texts = ['h1', HEADING, 'app-fight-meter tfoot td'].map((selector) =>
    page.querySelector(selector)?.textContent.trim(),
  );
  const isInert = [...page.querySelectorAll('div')].some(({ inert }) => inert);
  return [...texts, isInert ? 'inert' : undefined].filter((text) => text).join(', ');
}

describe('FightPage', () => {
  const startTime = time(0);
  const zone = 'ZONE_CHANGE,3052,"The Deeps",243';

  const wipe = readFight(
    at(0, zone),
    at(60, START),
    at(90, hit(unit(MAGE), unit(BOSS), { health: 420 }, { amount: 250 })),
    at(120, WIPE),
  );
  const kill = readFight(
    at(0, zone),
    at(300, START),
    at(310, cast(unit(MAGE))),
    at(310, aura('APPLIED', unit(MAGE), unit(MAGE))),
    at(330, hit(unit(MAGE), unit(BOSS), { health: 0 }, { amount: 400 })),
    at(340, death(unit(MAGE))),
    at(365, KILL),
  );
  const [otherStart = '', otherKill = ''] = [START, KILL].map((line) =>
    line.replace('3999,"Frost Warden"', '4000,"Ice Queen"'),
  );
  const killOfOther = readFight(at(0, zone), at(400, otherStart), at(460, otherKill));
  const found = [wipe, kill, killOfOther];

  /** Stores a log with both tries at a boss and the kill of another one, and what the browser keeps of each. */
  async function store(packedFights?: ArrayBuffer[]) {
    const fights = found.map(({ fight }) => summarize(fight));
    const log = { startTime, fileSize: 1, fights };
    await saveLog(log, packedFights ?? (await Promise.all(found.map(packFight))));
  }

  async function render(position: string, address = startTime.toString()) {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(FightPage);
    fixture.componentRef.setInput('startTime', address);
    fixture.componentRef.setInput('position', position);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const text = (selector: string) =>
      page.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim();
    const textBeforeLoading = page.textContent;
    await fixture.whenStable();
    return {
      textBeforeLoading,
      heading: text('h1'),
      lead: text('.lead'),
      damage: text('app-fight-meter tfoot td'),
      message: text('p:not(.lead, dialog *)'),
      fights: page.querySelectorAll('nav.tries a').length,
      share: text('app-share-button > button'),
      links: [...page.querySelectorAll('a')].map((link) => [
        link.textContent.trim(),
        link.getAttribute('href'),
      ]),
    };
  }

  /** Opens the kill as a visitor does, with the router. */
  async function open(query: string) {
    await store();
    const providers = [provideRouter(routes, withComponentInputBinding())];
    TestBed.configureTestingModule({ providers });
    const address = `/logs/${startTime.toString()}/1`;
    const { fixture } = await RouterTestingHarness.create(address + query);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const links = () => [...page.querySelectorAll<HTMLElement>('nav:not(.tries) a')];
    const fights = () => [...page.querySelectorAll<HTMLElement>('nav.tries a')];
    return {
      query: () => decodeURIComponent(TestBed.inject(Router).url.replace(address, '')),
      /** With the position of the try. */
      path: () => decodeURIComponent(TestBed.inject(Router).url).split('/').at(-1),
      title: () => TestBed.inject(Title).getTitle(),
      fights: () =>
        fights().map((link) => [
          link.textContent.trim(),
          link.getAttribute('href'),
          link.getAttribute('aria-current'),
        ]),
      /** Follows the link to another fight against the boss, with the keyboard. */
      switchTo: async (name: string) => {
        const link = fights().find(({ textContent }) => textContent.trim() === name);
        link?.focus();
        link?.click();
        await fixture.whenStable();
      },
      /** Follows the link to the wipe, and the one to another view before the wipe is open. */
      hurryToWipe: async (view: string) => {
        await TestBed.inject(Router).navigateByUrl(fights()[0]?.getAttribute('href') ?? '');
        fixture.detectChanges();
        links()
          .find(({ textContent }) => textContent === view)
          ?.click();
        await fixture.whenStable();
      },
      /** Opens the wipe, and the kill again before the wipe is open. */
      goThereAndBack: async (query: string) => {
        for (const position of ['0', '1']) {
          await TestBed.inject(Router).navigateByUrl(
            `/logs/${startTime.toString()}/${position}${query}`,
          );
          fixture.detectChanges();
        }
        await fixture.whenStable();
      },
      /** Tells what the page has while something happens, each time that this changes. */
      watch: async (read: (page: HTMLElement) => string, act: () => Promise<void>) => {
        const states = [read(page)];
        const observer = new MutationObserver(() => {
          if (read(page) !== states.at(-1)) {
            states.push(read(page));
          }
        });
        observer.observe(page, { attributes: true, childList: true, subtree: true });
        await act();
        observer.disconnect();
        return states;
      },
      heading: () => page.querySelector(HEADING)?.textContent,
      alert: () => page.querySelector('[role=alert]')?.textContent.trim(),
      analyses: () => links().map(({ textContent }) => textContent),
      current: () =>
        links()
          .filter((link) => link.getAttribute('aria-current') === 'page')
          .map(({ textContent }) => textContent),
      follow: async (name: string) => {
        links()
          .find(({ textContent }) => textContent === name)
          ?.click();
        await fixture.whenStable();
      },
      /** Follows the link from a death to the replay. The browser can give it the focus before. */
      watchDeath: async ({ hasFocus }: { hasFocus: boolean }) => {
        const link = [...page.querySelectorAll<HTMLElement>('app-death-recap a')].find(
          ({ textContent }) => textContent.trim() === 'Watch it in the replay',
        );
        if (hasFocus) {
          link?.focus();
        }
        link?.click();
        await fixture.whenStable();
      },
      focused: () => document.activeElement?.textContent.trim(),
      focusDeath: () => {
        page.querySelector<HTMLElement>('app-death-list li button')?.focus();
      },
      focus: (name: string) => {
        links()
          .find(({ textContent }) => textContent === name)
          ?.focus();
      },
      /** Moves the end of the slider under the chart. */
      slideTo: async (second: number) => {
        const input = page.querySelector<HTMLInputElement>('[aria-label=End]');
        if (input) {
          input.valueAsNumber = second;
          input.dispatchEvent(new Event('input'));
        }
        await fixture.whenStable();
      },
      change: async (newQuery: string) => {
        await TestBed.inject(Router).navigateByUrl(address + newQuery);
        await fixture.whenStable();
      },
      /** Opens the wipe without its link, as the back button does. */
      openWipe: async (query: string) => {
        await TestBed.inject(Router).navigateByUrl(`/logs/${startTime.toString()}/0${query}`);
        await fixture.whenStable();
      },
    };
  }

  beforeEach(() => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ['0', 'Frost Warden, try 1', 'Wipe · 42% left · 1 min 0 s', wipe, '250'],
    ['1', 'Frost Warden, kill', '1 min 5 s', kill, '400'],
  ])('opens the try at the position %s', async (position, heading, summary, { fight }, damage) => {
    await store();
    const page = await render(position);
    expect(page.textBeforeLoading).toBe('');
    expect(page).toMatchObject({ heading, lead: `${summary} · ${formatStart(fight)}`, damage });
    expect(page.links[0]).toEqual(['Back to The Deeps', `/logs/${startTime.toString()}`]);
    expect(page.share).toBe('Share this try');
    expect(TestBed.inject(Title).getTitle()).toBe(`${heading}, damage done - ForeverLogs`);
  });

  it('links to each fight against the boss, and to no other', async () => {
    const page = await open('');
    expect(page.fights()).toEqual([
      ['Try 1', `/logs/${startTime.toString()}/0`, null],
      ['Kill', `/logs/${startTime.toString()}/1`, 'true'],
    ]);
  });

  it('has no such links if there is only one', async () => {
    await store();
    const page = await render('2');
    expect(page.heading).toBe('Ice Queen, kill');
    expect(page.fights).toBe(0);
  });

  it.each([
    [
      'the players, what the rows are and the ability',
      `show=healing&by=target&player=${MAGE}&compare=${MAGE}&ability=Heal`,
      '',
    ],
    ['the side and the source', 'show=buffs&on=enemies&source=250001', ''],
    ['no part of the fight', 'show=damage-taken', '&from=5&to=40'],
    ['no open death', 'show=deaths', '&death=0&death=2'],
    ['no time of the replay', `show=replay&player=${MAGE}`, '&at=12.5'],
    [
      'the player and the pins of the survivability, but no open hit',
      `show=survivability&player=${MAGE}&pin=10&window=5`,
      '&from=5&to=40&death=0&hit=7',
    ],
  ])('switches to another try in the same view, with %s', async (_, kept, forgotten) => {
    const page = await open(`?${kept}${forgotten}`);
    const heading = page.heading();
    await page.switchTo('Try 1');
    expect(page.path()).toBe(`0?${kept}`);
    expect(page.title()).toMatch(/^Frost Warden, try 1, /);
    expect(page.heading()).toBe(heading);
    expect(page.fights().map(([name, , current]) => [name, current])).toEqual([
      ['Try 1', 'true'],
      ['Kill', null],
    ]);
    expect(page.focused()).toBe('Try 1');
  });

  it('shows the try before until the next one is open', async () => {
    const page = await open('');
    const states = await page.watch(readPage, () => page.switchTo('Try 1'));
    expect(states).toEqual([
      'Frost Warden, kill, Damage done, 400',
      'Frost Warden, try 1, Damage done, 400, inert',
      'Frost Warden, try 1, Damage done, 250',
    ]);
  });

  it('shows no other view of the try before, but the one that the visitor chose of the next', async () => {
    const page = await open('');
    const states = await page.watch(readPage, () => page.hurryToWipe('Deaths'));
    expect(states).toEqual([
      'Frost Warden, kill, Damage done, 400',
      'Frost Warden, try 1, Damage done, 400, inert',
      'Frost Warden, try 1, Deaths',
    ]);
    expect(page.path()).toBe('0?show=deaths');
    expect(page.current()).toEqual(['Deaths']);
  });

  it('has a new view, which follows the address, if the visitor comes straight back', async () => {
    const page = await open('?show=deaths');
    await page.goThereAndBack('?show=deaths');
    await page.change('?show=deaths&death=0');
    await page.watchDeath({ hasFocus: false });
    expect(page.query()).toBe(`?show=replay&player=${MAGE}&at=30`);
  });

  it('only opens the room once for all fights against the boss', async () => {
    const page = await open('?show=replay');
    const states = await page.watch(
      (element) => {
        const time = element.querySelector('app-replay-stage .time')?.textContent;
        return time?.replace(/\s+/g, ' ').trim() ?? 'nothing';
      },
      () => page.switchTo('Try 1'),
    );
    expect(states).toEqual(['0:00 / 1:05', '0:00 / 1:00']);
  });

  it('does not take a part of the fight to another try, even if it is not in the address yet', async () => {
    const page = await open('?from=5&to=40');
    await page.slideTo(30);
    const states = await page.watch(
      (element) => {
        const link = [...element.querySelectorAll('nav a')].find(
          ({ textContent }) => textContent === 'Deaths',
        );
        return link?.getAttribute('href')?.split('/').at(-1) ?? 'nothing';
      },
      () => page.switchTo('Try 1'),
    );
    expect(states).toEqual(['1?from=5&to=30&show=deaths', '0?show=deaths']);
  });

  it('shows the analysis that the visitor chooses', async () => {
    const page = await open('');
    expect(page.analyses()).toEqual([
      'Damage done',
      'Damage taken',
      'Healing',
      'Healing taken',
      'Buffs',
      'Debuffs',
      'Casts',
      'Interrupts',
      'Dispels',
      'Deaths',
      'Survivability',
      'Player analysis',
      'Replay',
      'Heatmap',
    ]);
    expect(page.current()).toEqual(['Damage done']);
    expect(page.heading()).toBe('Damage done');
    await page.follow('Healing');
    expect(page.query()).toBe('?show=healing');
    expect(page.current()).toEqual(['Healing']);
    expect(page.heading()).toBe('Healing');
    expect(page.title()).toBe('Frost Warden, kill, healing - ForeverLogs');
    await page.follow('Debuffs');
    expect(page.query()).toBe('?show=debuffs');
    expect(page.current()).toEqual(['Debuffs']);
    expect(page.heading()).toBe('Debuffs');
    expect(page.title()).toBe('Frost Warden, kill, debuffs - ForeverLogs');
    await page.follow('Interrupts');
    expect(page.query()).toBe('?show=interrupts');
    expect(page.current()).toEqual(['Interrupts']);
    expect(page.heading()).toBe('Interrupts');
    expect(page.title()).toBe('Frost Warden, kill, interrupts - ForeverLogs');
    await page.follow('Deaths');
    expect(page.query()).toBe('?show=deaths');
    expect(page.current()).toEqual(['Deaths']);
    expect(page.heading()).toBe('Deaths');
    expect(page.title()).toBe('Frost Warden, kill, deaths - ForeverLogs');
    await page.follow('Survivability');
    expect(page.query()).toBe('?show=survivability');
    expect(page.current()).toEqual(['Survivability']);
    expect(page.heading()).toBe('Survivability');
    expect(page.title()).toBe('Frost Warden, kill, survivability - ForeverLogs');
    await page.follow('Player analysis');
    expect(page.query()).toBe('?show=players');
    expect(page.current()).toEqual(['Player analysis']);
    expect(page.heading()).toBe('Player analysis');
    expect(page.title()).toBe('Frost Warden, kill, player analysis - ForeverLogs');
    await page.follow('Replay');
    expect(page.query()).toBe('?show=replay');
    expect(page.current()).toEqual(['Replay']);
    expect(page.heading()).toBe('Replay');
    expect(page.title()).toBe('Frost Warden, kill, replay - ForeverLogs');
    await page.follow('Heatmap');
    expect(page.query()).toBe('?show=heatmap');
    expect(page.current()).toEqual(['Heatmap']);
    expect(page.heading()).toBe('Heatmap');
    expect(page.title()).toBe('Frost Warden, kill, heatmap - ForeverLogs');
  });

  it('keeps the players and the part of the fight for another analysis, but nothing else', async () => {
    const player = `by=ability&player=${MAGE}&compare=${MAGE}&from=5&to=40`;
    const page = await open(`?${player}&ability=Frostbolt&target=250001`);
    await page.follow('Damage taken');
    expect(page.query()).toBe(`?${player}&show=damage-taken`);
    await page.change(`?${player}&show=damage-taken&source=250001`);
    await page.follow('Buffs');
    expect(page.query()).toBe(`?${player}&show=buffs`);
    await page.change(`?${player}&show=buffs&on=enemies`);
    await page.follow('Casts');
    expect(page.query()).toBe(`?${player}&show=casts`);
    await page.change(`?${player}&show=casts&on=enemies&source=250001`);
    await page.follow('Deaths');
    expect(page.query()).toBe(`?${player}&show=deaths`);
    await page.change(`?${player}&show=deaths&death=0&death=2`);
    await page.follow('Survivability');
    expect(page.query()).toBe(`?${player}&show=survivability`);
    const choices = 'death=0&hit=7&mark=10&pin=17&window=5&health=percent&shields=no';
    await page.change(`?${player}&show=survivability&${choices}`);
    await page.follow('Player analysis');
    expect(page.query()).toBe(`?${player}&show=players`);
    await page.follow('Replay');
    expect(page.query()).toBe(`?${player}&show=replay`);
    await page.change(`?${player}&show=replay&at=12.5`);
    await page.follow('Damage done');
    expect(page.query()).toBe(`?${player}&show=damage-done`);
  });

  it.each(['damage-done', 'buffs', 'casts', 'survivability'])(
    'keeps a part of the fight that the address does not have yet, from %s',
    async (show) => {
      const page = await open(`?show=${show}&from=5&to=40`);
      await page.slideTo(30);
      expect(page.query()).toBe(`?show=${show}&from=5&to=40`);
      await page.follow('Deaths');
      expect(page.query()).toBe('?show=deaths&from=5&to=30');
    },
  );

  it('moves the focus to the link of a view if a link in another view opened it', async () => {
    const page = await open('?show=deaths&death=0');
    await page.watchDeath({ hasFocus: true });
    expect(page.query()).toBe(`?show=replay&player=${MAGE}&at=30`);
    expect(page.focused()).toBe('Replay');
  });

  it('moves the focus to the link of the view if it was in the same view of another try', async () => {
    const page = await open('?show=deaths');
    page.focusDeath();
    await page.openWipe('?show=deaths');
    expect(page.focused()).toBe('Deaths');
  });

  it('does not move the focus as long as something has it', async () => {
    const page = await open('?show=deaths');
    page.focus('Healing');
    await page.change('?show=replay');
    expect(page.current()).toEqual(['Replay']);
    expect(page.focused()).toBe('Healing');
  });

  it('does not move the focus if the link did not have it, as in Safari', async () => {
    const page = await open('?show=deaths&death=0');
    await page.watchDeath({ hasFocus: false });
    expect(page.current()).toEqual(['Replay']);
    expect(document.activeElement).toBe(document.body);
  });

  it('only loses the view that crashes, until the visitor opens it again', async () => {
    const page = await open('');
    const crash = new Error('Invented crash');
    const report = vi.spyOn(TestBed.inject(ErrorHandler), 'handleError').mockReturnValue();
    const find = vi.spyOn(DAMAGE_TAKEN, 'find').mockImplementation(() => {
      throw crash;
    });
    await page.follow('Damage taken');
    expect(page.alert()).toContain('Something went wrong');
    expect(page.heading()).toBeUndefined();
    expect(report).toHaveBeenCalledWith(crash);
    await page.follow('Healing');
    expect(page.alert()).toBeUndefined();
    expect(page.heading()).toBe('Healing');
    find.mockRestore();
    await page.follow('Damage taken');
    expect(page.alert()).toBeUndefined();
    expect(page.heading()).toBe('Damage taken');
  });

  it('still shows the view of another try after it crashed', async () => {
    const page = await open('');
    vi.spyOn(TestBed.inject(ErrorHandler), 'handleError').mockReturnValue();
    vi.spyOn(DAMAGE_TAKEN, 'find').mockImplementation((fight) => {
      if (fight.result === 'kill') {
        throw new Error('Invented crash');
      }
      return [];
    });
    await page.follow('Damage taken');
    expect(page.alert()).toContain('Something went wrong');
    await page.switchTo('Try 1');
    expect(page.alert()).toBeUndefined();
    expect(page.heading()).toBe('Damage taken');
  });

  it('shows the damage done if the address has something unknown', async () => {
    const page = await open('?show=room');
    expect(page.current()).toEqual(['Damage done']);
    expect(page.heading()).toBe('Damage done');
  });

  it('keeps its title when a filter changes the address', async () => {
    const page = await open('?show=healing');
    await page.change('?show=healing&by=ability');
    expect(page.title()).toBe('Frost Warden, kill, healing - ForeverLogs');
  });

  it.each([
    ['the log does not have it', '3', startTime.toString()],
    ['its position is not a number', 'last', startTime.toString()],
    ['the browser does not have the log', '0', '1'],
  ])('says that there is no such try if %s', async (_, position, address) => {
    await store();
    const page = await render(position, address);
    expect(page.textBeforeLoading).toBe('');
    expect(page.heading).toBe('Try not found');
    expect(page.share).toBeUndefined();
    expect(TestBed.inject(Title).getTitle()).toBe('Try - ForeverLogs');
    expect(page.links.at(-1)).toEqual(['Go to your logs', '/']);
  });

  it.each([
    ['is damaged', [new ArrayBuffer(8), new ArrayBuffer(8)]],
    ['is missing', []],
  ])('explains what to do if what the browser keeps of the try %s', async (_, packedFights) => {
    await store(packedFights);
    const page = await render('0');
    expect(page.heading).toBe('Frost Warden, try 1');
    expect(page.damage).toBeUndefined();
    expect(page.message).toContain('This browser could not open the try.');
  });

  it('does not say that a try is missing if the browser does not let the site read it', async () => {
    await store();
    vi.stubGlobal('indexedDB', undefined);
    const page = await render('0');
    expect(page.heading).toBe('This try could not be opened');
    expect(page.lead).toContain('Your browser does not let this site read stored logs.');
  });
});
