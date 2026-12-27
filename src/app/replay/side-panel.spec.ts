import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  at,
  combatantInfo,
  death,
  MAGE,
  START,
  unit,
  WIPE,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import type { ReplayUnit } from './replay';
import { ReplayClock } from './replay-clock';
import { SidePanel } from './side-panel';

describe('SidePanel', () => {
  /** A player without any health has no place. */
  function player(id: string, health?: number, isDead = false): ReplayUnit {
    const place = { x: 0, y: 0, facing: 0, isGuess: false };
    const now = health === undefined ? undefined : { ...place, health };
    return { id, name: `${id} Thornwell`, role: 'player', color: 'var(--mage)', isDead, now };
  }

  const PLAYERS = [
    player('Arvendel', 1),
    player('Brenna', 0.6204),
    player('Corwin', 0.0001),
    player('Dorian', 0, true),
    player('Elowen'),
    player('Fenwick', undefined, true),
    player('Gisela'),
  ];

  async function render(players = PLAYERS) {
    const { fight } = readFight(
      ...[at(100, START), at(100, combatantInfo(MAGE, 1482))],
      ...[at(120, death(unit(MAGE))), at(160, WIPE)],
    );
    const clock = TestBed.runInInjectionContext(() => new ReplayClock(signal(60_000), signal(0)));
    const fixture = TestBed.createComponent(SidePanel);
    Object.entries({ players, fight, phases: [], clock }).forEach(([name, value]) => {
      fixture.componentRef.setInput(name, value);
    });
    await fixture.whenStable();
    const panel = fixture.nativeElement as HTMLElement;
    const read = (selector: string) =>
      [...panel.querySelectorAll(selector)].map(({ textContent }) =>
        textContent.replace(/\s+/g, ' ').trim(),
      );
    return {
      /** The heading, and whether only screen readers have it. */
      heading: () => [...read('h3'), panel.querySelector('h3')?.matches('.visually-hidden')],
      summary: () => read('header p').join(),
      /** Whether the visitor can choose what the panel has, and how many lines there are. */
      content: () =>
        ['header input', 'app-raid-list li', 'app-journal-list li'].map(
          (selector) => panel.querySelectorAll(selector).length,
        ),
      choose: async (name: string) => {
        const radios = [...panel.querySelectorAll('input')];
        radios.find(({ labels }) => labels?.[0]?.textContent.trim() === name)?.click();
        await fixture.whenStable();
      },
      /** Clicks on the button that minimizes the panel, and gives the name that it had. */
      toggle: async () => {
        const [name] = read('header button');
        panel.querySelector<HTMLElement>('header button')?.click();
        await fixture.whenStable();
        return name;
      },
    };
  }

  it('tells how many of the raid are alive', async () => {
    const { summary } = await render();
    expect(summary()).toBe('3 of 7 alive, 2 not seen');
  });

  it('does not tell how many it has not seen if the log shows everybody', async () => {
    const { summary } = await render(PLAYERS.slice(0, 4));
    expect(summary()).toBe('3 of 4 alive');
  });

  it('has the raid or the journal, and the same one for the next try', async () => {
    const { heading, content, choose } = await render();
    expect(heading()).toEqual(['Raid', true]);
    expect(content()).toEqual([2, 7, 0]);
    await choose('Journal');
    expect(heading()).toEqual(['Journal', true]);
    expect(content()).toEqual([2, 0, 1]);
    const next = await render();
    expect(next.content()).toEqual([2, 0, 1]);
    await next.choose('Raid');
    expect(next.content()).toEqual([2, 7, 0]);
  });

  it('only keeps its heading while it is minimized, also for the next try', async () => {
    const { heading, summary, content, choose, toggle } = await render();
    expect(await toggle()).toBe('Minimize the raid');
    expect(heading()).toEqual(['Raid', false]);
    expect(summary()).toBe('3 of 7 alive, 2 not seen');
    expect(content()).toEqual([0, 0, 0]);
    expect(await toggle()).toBe('Show the raid');
    expect(content()).toEqual([2, 7, 0]);
    await choose('Journal');
    expect(await toggle()).toBe('Minimize the journal');
    const next = await render();
    expect(next.heading()).toEqual(['Journal', false]);
    expect(await next.toggle()).toBe('Show the journal');
    expect(next.content()).toEqual([2, 0, 1]);
  });
});
