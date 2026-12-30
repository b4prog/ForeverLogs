import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  at,
  aura,
  BOSS,
  combatantInfo,
  death,
  hit,
  MAGE,
  START,
  unit,
  WARLOCK,
  WIPE,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { findOccurrences } from '../mechanics/find-occurrences';
import { findPhases } from '../mechanics/find-phases';
import type { KnownBoss } from '../mechanics/mechanic';
import { JournalList } from './journal-list';
import { ReplayClock } from './replay-clock';
import { ReplayLayout } from './replay-layout';

const [MARK, SHELL, BLAST] = [901, 902, 903];
const FROST_WARDEN: KnownBoss = {
  name: 'Frost Warden',
  mechanics: [
    { name: 'Mark', signal: { kind: 'aura', on: 'player', spells: [MARK] } },
    { name: 'Blast', hits: [BLAST] },
  ],
  phases: [{ name: 'Ice' }, { name: 'Shell', start: { kind: 'auraStart', spell: SHELL } }],
};

describe('JournalList', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];
  const attack = { spell: `${BLAST.toString()},"Blast",16` };
  /** What happens in a wipe that takes 60 seconds. */
  const EVENTS = [
    at(110, aura('APPLIED', boss, mage, MARK)),
    at(120, aura('APPLIED', boss, boss, SHELL)),
    at(125, hit(boss, warlock, {}, attack)),
    at(135, hit(boss, mage, { health: 0 }, attack)),
    at(135, death(mage)),
  ];
  const [ICE, FIRST, SHIELD, SECOND, THIRD] = [
    '0:00 Ice',
    '0:10 Arcane Intellect on Ilvara',
    '0:20 Shell',
    '0:25 Blast hit Morthan',
    '0:35 Blast hit Ilvara, killed Ilvara',
  ];
  const SUMMARY = 'This cost a life: Blast.';

  /** Opens the journal while the replay is at the pull. */
  async function render(events = EVENTS, known?: KnownBoss) {
    const { fight } = readFight(
      at(100, START),
      at(100, combatantInfo(MAGE, 1482)),
      at(100, combatantInfo(WARLOCK, 1490)),
      ...events,
      at(160, WIPE),
    );
    const clock = TestBed.runInInjectionContext(() => new ReplayClock(signal(60_000), signal(0)));
    const fixture = TestBed.createComponent(JournalList);
    const occurrences = known ? findOccurrences(fight, known) : [];
    const inputs = { fight, boss: known, occurrences, phases: findPhases(fight, known), clock };
    Object.entries(inputs).forEach(([name, value]) => {
      fixture.componentRef.setInput(name, value);
    });
    await fixture.whenStable();
    const journal = fixture.nativeElement as HTMLElement;
    const read = (selector: string) =>
      [...journal.querySelectorAll(selector)].map(({ textContent }) =>
        textContent.replace(/\s+/g, ' ').trim(),
      );
    return {
      ...{ fixture, journal, clock, read },
      /** The headings and the lines. */
      list: () => read('h4, li'),
      /** The line that is marked, and what tells that to screen readers. */
      current: () => [...read('.current'), ...read('[aria-current=true]')],
      descriptions: () =>
        [...journal.querySelectorAll('.box button')].flatMap((button) =>
          read(`#${button.getAttribute('aria-describedby') ?? ''}`),
        ),
      click: async (text: string) => {
        const buttons = [...journal.querySelectorAll('button')];
        buttons.find(({ textContent }) => textContent.trim() === text)?.click();
        await fixture.whenStable();
      },
      goTo: async (time: number) => {
        clock.goTo(time);
        await fixture.whenStable();
      },
      /** The names of the players, with the color of their class. */
      names: () =>
        [...journal.querySelectorAll<HTMLElement>('.name')].map(
          ({ textContent, style }) => `${textContent} ${style.getPropertyValue('--class')}`,
        ),
      isFiltered: () => journal.querySelector('input')?.checked,
      filter: async () => {
        journal.querySelector('input')?.click();
        await fixture.whenStable();
      },
      /** Clicks on the button that minimizes the journal, and gives the name that it had. */
      toggle: async () => {
        const [name] = read('app-panel-heading button');
        journal.querySelector<HTMLElement>('app-panel-heading button')?.click();
        await fixture.whenStable();
        return name;
      },
    };
  }

  it('tells what happened, with a heading for each phase', async () => {
    const { list, read } = await render(EVENTS, FROST_WARDEN);
    expect(list()).toEqual([ICE, FIRST, SHIELD, SECOND, THIRD]);
    expect(read('h4')).toEqual([ICE, SHIELD]);
    expect(read('strong')).toEqual(['killed', 'Ilvara']);
    expect(read('p')).toEqual([SUMMARY]);
  });

  it('has each player in the color of their class', async () => {
    const { names } = await render(EVENTS, FROST_WARDEN);
    const [mageName, warlockName] = ['Ilvara var(--mage)', 'Morthan var(--warlock)'];
    expect(names()).toEqual([mageName, warlockName, mageName, mageName]);
  });

  it('only keeps its heading while it is minimized', async () => {
    const { list, read, isFiltered, toggle, goTo, current } = await render(EVENTS, FROST_WARDEN);
    expect(await toggle()).toBe('Minimize the journal');
    expect([list(), read('p'), isFiltered()]).toEqual([[], [], undefined]);
    expect(read('h3')).toEqual(['Journal']);
    await goTo(25_000);
    expect(await toggle()).toBe('Show the journal');
    expect(list()).toHaveLength(5);
    expect(isFiltered()).toBe(false);
    expect(current()).toEqual([SECOND, '0:25']);
  });

  it('describes each time to screen readers', async () => {
    const { list, descriptions } = await render(EVENTS, FROST_WARDEN);
    expect(descriptions()).toEqual(list().map((text) => text.slice(5)));
  });

  it('marks the line of what happened last', async () => {
    const { current, goTo } = await render(EVENTS, FROST_WARDEN);
    const currents: string[][] = [];
    for (const time of [0, 9999, 10_000, 24_999, 25_000, 60_000, 12_000]) {
      await goTo(time);
      currents.push(current());
    }
    const [first, second, third] = [FIRST, SECOND, THIRD].map((line) => [line, line.slice(0, 4)]);
    expect(currents).toEqual([[], [], first, first, second, third, first]);
  });

  it.each([
    ['a line', '0:25', 22],
    ['a phase', '0:20', 17],
    ['the first phase, but not before the pull', '0:00', 0],
    ['what cost a life', 'Blast.', 32],
  ])('goes to 3 seconds before %s', async (_, text, second) => {
    const { click, clock } = await render(EVENTS, FROST_WARDEN);
    clock.goTo(50_000);
    await click(text);
    expect([clock.time(), clock.isPlaying()]).toEqual([1000 * second, false]);
  });

  it('can leave out what did not cost a life, and still does for the next try', async () => {
    const { list, isFiltered, filter, goTo, current } = await render(EVENTS, FROST_WARDEN);
    expect(isFiltered()).toBe(false);
    await goTo(30_000);
    await filter();
    expect(list()).toEqual([SHIELD, THIRD]);
    // The replay has not come to the first of these lines yet.
    expect(current()).toEqual([]);
    const next = await render(EVENTS, FROST_WARDEN);
    expect(next.isFiltered()).toBe(true);
    expect(next.list()).toEqual([SHIELD, THIRD]);
    await next.filter();
    expect(next.list()).toEqual([ICE, FIRST, SHIELD, SECOND, THIRD]);
  });

  it.each([
    ['nobody died', EVENTS.slice(0, 3), [ICE, FIRST, SHIELD, SECOND], []],
    ['everything cost a life', EVENTS.slice(3), [ICE, THIRD], [SUMMARY]],
  ])('has all lines and no filter if %s', async (_, events, lines, texts) => {
    TestBed.inject(ReplayLayout).hasOnlyDeaths.set(true);
    const { list, isFiltered, read } = await render(events, FROST_WARDEN);
    expect(isFiltered()).toBeUndefined();
    expect(list()).toEqual(lines);
    expect(read('p')).toEqual(texts);
  });

  describe('with more lines than place', () => {
    /** One line for each 6 seconds, after the heading of the only phase. The line of 0:45 costs a life. */
    const BLASTS = Array.from({ length: 10 }, (_, index) => 103 + 6 * index).flatMap((second) =>
      second === 145
        ? [at(second, hit(boss, mage, { health: 0 }, attack)), at(second, death(mage))]
        : [at(second, hit(boss, warlock, {}, attack))],
    );

    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    /** The box has 30 pixels, which is enough for 3 rows. This has to tell where they are: jsdom has no layout. */
    async function renderLong(rowHeight = 10) {
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        const list = this.closest('.box');
        const row = [...(list?.querySelectorAll('h4, li') ?? [])].indexOf(this);
        return row < 0
          ? new DOMRect(0, 0, 100, 30)
          : new DOMRect(0, rowHeight * row - (list?.scrollTop ?? 0), 100, rowHeight);
      });
      const { fixture, journal, filter, toggle } = await render(BLASTS, FROST_WARDEN);
      const clock = { time: signal(0), jumps: signal(0) };
      fixture.componentRef.setInput('clock', clock);
      const [box] = [...journal.querySelectorAll('.box')] as [Element];
      const [button] = [...box.querySelectorAll('button')] as [HTMLButtonElement];
      /** Tells how far the box is scrolled then. Unlike a browser, jsdom scrolls beyond the start. */
      const goOn = async (second: number) => {
        clock.time.set(1000 * second);
        await fixture.whenStable();
        return Math.max(0, box.scrollTop);
      };
      return {
        ...{ goOn, button, toggle },
        /** The box is another one after the visitor minimized the journal. */
        measure: () => journal.querySelector('.box')?.scrollTop,
        goTo: (second: number) => {
          clock.jumps.update((count) => count + 1);
          return goOn(second);
        },
        scroll: (place: number) => {
          box.scrollTop = place;
          box.dispatchEvent(new Event('scroll'));
        },
        filter: async () => {
          await filter();
          return box.scrollTop;
        },
      };
    }

    it('keeps the current line in sight', async () => {
      const { goOn, goTo } = await renderLong();
      expect([await goOn(0), await goOn(9)]).toEqual([0, 0]);
      // A line that is out of sight goes to the middle, so that the next one is in sight too.
      expect([await goOn(15), await goOn(21), await goOn(27)]).toEqual([25, 25, 45]);
      expect([await goTo(15), await goTo(9)]).toEqual([25, 15]);
      // Before the first line, this is the start.
      expect(await goTo(1)).toBe(0);
    });

    it('keeps the start of a line in sight that is longer than half of the journal', async () => {
      const { goOn, scroll } = await renderLong(20);
      expect(await goOn(15)).toBe(60);
      scroll(60);
      expect([await goOn(21), await goOn(27)]).toEqual([80, 100]);
    });

    it('goes on after a line that is longer than the journal', async () => {
      const { goOn, scroll } = await renderLong(40);
      expect(await goOn(15)).toBe(120);
      scroll(120);
      expect(await goOn(21)).toBe(160);
    });

    it('keeps the current line above the end of the window', async () => {
      vi.stubGlobal('innerHeight', 20);
      const { goOn } = await renderLong();
      expect([await goOn(3), await goOn(9), await goOn(15)]).toEqual([0, 20, 20]);
      expect(await goOn(21)).toBe(40);
    });

    it('shows the current line to somebody who opens the journal again', async () => {
      const { goOn, toggle, measure } = await renderLong();
      await goOn(27);
      await toggle();
      expect(measure()).toBeUndefined();
      await toggle();
      expect(measure()).toBe(45);
    });

    it('stays where the visitor reads until the replay comes there', async () => {
      const { goOn, scroll } = await renderLong();
      await goOn(15);
      scroll(50);
      expect([await goOn(21), await goOn(27), await goOn(45)]).toEqual([50, 50, 75]);
    });

    it('goes on if the visitor comes back to the current line', async () => {
      const { goOn, scroll } = await renderLong();
      await goOn(27);
      scroll(0);
      expect(await goOn(28)).toBe(0);
      scroll(30);
      expect(await goOn(33)).toBe(55);
    });

    it('shows the current line to somebody who looks for another time', async () => {
      const { goOn, goTo, scroll } = await renderLong();
      await goOn(27);
      scroll(0);
      expect([await goTo(33), await goOn(45)]).toEqual([55, 75]);
    });

    it('does not move while somebody uses it with the keyboard', async () => {
      const { goOn, goTo, scroll, button } = await renderLong();
      await goOn(27);
      button.focus();
      scroll(0);
      expect([await goOn(33), await goTo(39)]).toEqual([0, 0]);
      button.blur();
      expect(await goOn(45)).toBe(75);
    });

    it('shows the current line to somebody who filters the lines', async () => {
      const { goOn, filter } = await renderLong();
      await goOn(46);
      // Only the heading is above the line then.
      expect([await filter(), await filter()]).toEqual([5, 75]);
    });
  });

  it('only has the deaths of a boss that the site does not know', async () => {
    const { list, read } = await render();
    expect(read('p')).toEqual([
      'This cost a life: Blast from Frost Warden.',
      expect.stringMatching(/does not know .* only has the deaths/),
    ]);
    expect(list()).toEqual(['0:35 Blast from Frost Warden killed Ilvara']);
  });

  it('says that something can be missing if the boss is only known from guides', async () => {
    const { list, read } = await render(EVENTS, { ...FROST_WARDEN, isFromGuides: true });
    expect(read('p')).toEqual([
      SUMMARY,
      expect.stringMatching(/only from guides, .* can be missing/),
    ]);
    expect(list()).toEqual([ICE, FIRST, SHIELD, SECOND, THIRD]);
  });

  it('says so if it has nothing to tell', async () => {
    const unknown = await render([]);
    expect(unknown.read('p')).toHaveLength(2);
    expect(unknown.read('p')[1]).toBe('Nobody died.');
    const known = await render([], FROST_WARDEN);
    expect(known.read('p')).toEqual(['There is nothing to tell about this try.']);
    expect(known.list()).toEqual([ICE]);
  });
});
