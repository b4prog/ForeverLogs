import { TestBed } from '@angular/core/testing';
import type { CastMoment } from '../combat-log/cast-track';
import { inventSpell } from '../combat-log/testing/invented-spell';
import { RaidList } from './raid-list';
import type { ReplayUnit } from './replay';

describe('RaidList', () => {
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

  async function render(chosen?: string, players = PLAYERS) {
    const fixture = TestBed.createComponent(RaidList);
    fixture.componentRef.setInput('players', players);
    fixture.componentRef.setInput('chosen', chosen);
    const clicked: string[] = [];
    fixture.componentInstance.clicked.subscribe((id) => clicked.push(id));
    await fixture.whenStable();
    const list = fixture.nativeElement as HTMLElement;
    const read = ({ textContent }: Element) => textContent.replace(/\s+/g, ' ').trim();
    const buttons = [...list.querySelectorAll<HTMLElement>('li button')];
    return {
      clicked,
      title: [...list.querySelectorAll('h3, h3 + p')].map(read),
      texts: buttons.map(read),
      bars: [...list.querySelectorAll<HTMLElement>('app-unit-bars .health span')].map(
        ({ style }) => [style.width, style.background],
      ),
      targetBars: [...list.querySelectorAll<HTMLElement>('.target .bar span')].map(({ style }) => [
        style.width,
        style.background,
      ]),
      resources: [...list.querySelectorAll('.resource')].map((bar) => {
        const filling = bar.querySelector<HTMLElement>('span');
        return filling ? [filling.style.width, filling.style.background] : undefined;
      }),
      icons: buttons.map((button) => button.querySelectorAll('app-class-icon').length),
      pressed: buttons.map((button) => button.getAttribute('aria-pressed')),
      click: (position: number) => buttons[position]?.click(),
      count: () => list.querySelectorAll('li').length,
      toggle: async () => {
        const button = list.querySelector<HTMLElement>('app-panel-heading button');
        const name = button?.textContent.trim();
        button?.click();
        await fixture.whenStable();
        return name;
      },
    };
  }

  it('shows how healthy everybody is, and how many are alive', async () => {
    const { title, texts, bars } = await render();
    expect(title).toEqual(['Raid', '3 of 7 alive, 2 not seen']);
    expect(texts).toEqual([
      'Arvendel Thornwell 100%',
      'Brenna Thornwell 63%',
      // This player still has a bit of health.
      'Corwin Thornwell 1%',
      'Dorian Thornwell Dead',
      'Elowen Thornwell Not seen',
      'Fenwick Thornwell Dead',
      'Gisela Thornwell Not seen',
    ]);
    const widths = ['100%', '63%', '1%', '0%', '0%', '0%', '0%'];
    expect(bars).toEqual(widths.map((width) => [width, 'var(--mage)']));
  });

  it('shows the class of a player, also to screen readers, if the site knows it', async () => {
    const [first, ...others] = PLAYERS.slice(0, 2);
    const players = first ? [{ ...first, playerClass: 'Mage' as const }, ...others] : [];
    const { texts, icons } = await render(undefined, players);
    expect(texts).toEqual(['Arvendel Thornwell Mage 100%', 'Brenna Thornwell 63%']);
    expect(icons).toEqual([1, 0]);
  });

  it('shows what everybody casts', async () => {
    const [first, ...others] = PLAYERS;
    const cast: CastMoment = {
      state: 'casting',
      spells: [inventSpell('Frostbolt')],
      age: 500,
      progress: 0.25,
    };
    const { texts } = await render(undefined, first ? [{ ...first, cast }, ...others] : []);
    expect(texts.slice(0, 2)).toEqual([
      'Arvendel Thornwell 100% casting Frostbolt',
      'Brenna Thornwell 63%',
    ]);
  });

  it('shows the resource of a player, and the target of the cast', async () => {
    const [first] = PLAYERS;
    const place = { x: 0, y: 0, facing: 0, isGuess: false, health: 1 };
    const now = { ...place, resource: { kind: 'rage' as const, part: 0.254 } };
    const cast: CastMoment = { state: 'finished', spells: [inventSpell('Execute')], age: 0 };
    const target = { name: 'Frost Warden', color: 'var(--loss)' };
    const { texts, resources } = await render(
      undefined,
      first ? [{ ...first, now, cast, target }, first] : [],
    );
    expect(texts).toEqual([
      'Arvendel Thornwell 100% 26% rage has cast Execute → on Frost Warden',
      'Arvendel Thornwell 100%',
    ]);
    // The other player has the place for it, so that the bars stay in line.
    expect(resources).toEqual([['26%', 'var(--rage)'], undefined]);
  });

  it('shows the health and the resource of the target', async () => {
    const [first] = PLAYERS;
    const cast: CastMoment = { state: 'finished', spells: [inventSpell('Mana Burn')], age: 0 };
    const place = { x: 0, y: 0, facing: 0, isGuess: false };
    const now = { ...place, health: 0.321, resource: { kind: 'mana' as const, part: 0.5 } };
    const target = { name: 'Frost Warden', color: 'var(--loss)', now };
    const { texts, targetBars } = await render(
      undefined,
      first ? [{ ...first, cast, target }] : [],
    );
    expect(texts).toEqual([
      'Arvendel Thornwell 100% has cast Mana Burn → on Frost Warden 33% 50% mana',
    ]);
    expect(targetBars).toEqual([
      ['33%', 'var(--loss)'],
      ['50%', 'var(--mana)'],
    ]);
  });

  it('does not tell how many it has not seen if the log shows everybody', async () => {
    const { title } = await render(undefined, PLAYERS.slice(0, 4));
    expect(title).toEqual(['Raid', '3 of 4 alive']);
  });

  it('marks the player that the visitor chose, and tells on whom they click', async () => {
    const { pressed, click, clicked } = await render('Brenna');
    expect(pressed.join(' ')).toBe('false true false false false false false');
    click(3);
    click(1);
    expect(clicked).toEqual(['Dorian', 'Brenna']);
  });

  it('only keeps its heading while it is minimized', async () => {
    const { title, count, toggle } = await render();
    expect(await toggle()).toBe('Minimize the raid');
    expect(count()).toBe(0);
    expect(title).toEqual(['Raid', '3 of 7 alive, 2 not seen']);
    expect(await toggle()).toBe('Show the raid');
    expect(count()).toBe(7);
  });
});
