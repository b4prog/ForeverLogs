import { TestBed } from '@angular/core/testing';
import { RaidList } from './raid-list';
import type { ReplayUnit } from './replay';

describe('RaidList', () => {
  function player(id: string, now?: { health: number; isDead?: boolean }): ReplayUnit {
    const place = { x: 0, y: 0, facing: 0, isGuess: false };
    return {
      ...{ id, name: `${id} Thornwell`, role: 'player', color: 'var(--mage)' },
      now: now && { ...place, isDead: false, ...now },
    };
  }

  const PLAYERS = [
    player('Arvendel', { health: 1 }),
    player('Brenna', { health: 0.6204 }),
    player('Corwin', { health: 0.0001 }),
    player('Dorian', { health: 0, isDead: true }),
    player('Elowen'),
  ];

  async function render(chosen?: string) {
    const fixture = TestBed.createComponent(RaidList);
    fixture.componentRef.setInput('players', PLAYERS);
    fixture.componentRef.setInput('chosen', chosen);
    const clicked: string[] = [];
    fixture.componentInstance.clicked.subscribe((id) => clicked.push(id));
    await fixture.whenStable();
    const list = fixture.nativeElement as HTMLElement;
    const read = ({ textContent }: Element) => textContent.replace(/\s+/g, ' ').trim();
    const buttons = [...list.querySelectorAll('button')];
    return {
      clicked,
      title: [...list.querySelectorAll('h3')].map(read),
      texts: buttons.map(read),
      bars: [...list.querySelectorAll<HTMLElement>('.bar span')].map(({ style }) => [
        style.width,
        style.background,
      ]),
      pressed: buttons.map((button) => button.getAttribute('aria-pressed')),
      click: (position: number) => buttons[position]?.click(),
    };
  }

  it('shows how healthy everybody is, and how many are alive', async () => {
    const { title, texts, bars } = await render();
    expect(title).toEqual(['Raid 4 of 5 alive']);
    expect(texts).toEqual([
      'Arvendel Thornwell 100%',
      'Brenna Thornwell 63%',
      // Nobody who is alive has 0%.
      'Corwin Thornwell 1%',
      'Dorian Thornwell Dead',
      'Elowen Thornwell Not seen',
    ]);
    expect(bars).toEqual(['100%', '63%', '1%', '0%', '0%'].map((width) => [width, 'var(--mage)']));
  });

  it('marks the player that the visitor chose, and tells on whom they click', async () => {
    const { pressed, click, clicked } = await render('Brenna');
    expect(pressed).toEqual(['false', 'true', 'false', 'false', 'false']);
    click(3);
    click(1);
    expect(clicked).toEqual(['Dorian', 'Brenna']);
  });
});
