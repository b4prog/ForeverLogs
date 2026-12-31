import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  at,
  aura,
  BOSS,
  cast,
  castStart,
  combatantInfo,
  death,
  FROSTBOLT,
  heal,
  hit,
  IMP,
  KILL,
  MAGE,
  OTHER_BOSS,
  placeMarker,
  removeMarker,
  START,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { goBack } from '../fight/testing/go-back';
import { KNOWN_BOSSES } from '../mechanics/known-bosses';
import { ReplayLayout } from './replay-layout';
import { ReplayStage } from './replay-stage';
import { UnitMarks } from './unit-marks';

describe('ReplayStage', () => {
  const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

  /** A hall of 100 yards from the west to the east, and 50 from the north to the south. */
  const ROOM = {
    floor: [[0, 0, 0, 100, 50, 100, 50, 0]],
    frame: { south: 0, north: 50, east: 0, west: 100 },
  };

  /** What happens in a kill that takes a bit more than 60 seconds. */
  const EVENTS = [
    at(100, combatantInfo(MAGE, 1482)),
    at(100, combatantInfo(WARLOCK, 1490)),
    at(100, cast(mage, { x: 10, y: 90, health: 1000 })),
    at(101, cast(warlock, { x: 10, y: 80, health: 1000 })),
    at(102, hit(mage, boss, { x: 25, y: 50, health: 800 })),
    at(104, cast(mage, { x: 30, y: 90, health: 500 })),
    at(105, hit(mage, unit(IMP), { x: 40, y: 50, level: 62 })),
    at(120, hit(boss, warlock, { x: 10, y: 80, health: 0 })),
    at(120, death(warlock)),
    at(150, hit(mage, boss, { x: 25, y: 50, health: 200 })),
  ];

  /** Opens this address after the one of the start, which the back button goes to. */
  async function render(address = '', events = EVENTS, encounter = 3999) {
    const [start, kill] = [START, KILL].map((line) => line.replace('3999', encounter.toString()));
    const { fight } = readFight(at(100, start ?? ''), ...events, at(160.5, kill ?? ''));

    @Component({
      imports: [ReplayStage],
      template: '<app-replay-stage [fight]="fight" [room]="room" />',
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
    /** What a screen reader finds. */
    const texts = (selector: string) =>
      [...page.querySelectorAll(selector)].map((element) => {
        const copy = element.cloneNode(true) as Element;
        copy.querySelectorAll('[aria-hidden=true]').forEach((hidden) => {
          hidden.remove();
        });
        return copy.textContent.replace(/\s+/g, ' ').trim();
      });
    const click = async (selector: string, position = 0) => {
      page.querySelectorAll<HTMLElement>(selector)[position]?.click();
      await fixture.whenStable();
    };
    const options = () => [...page.querySelectorAll<HTMLElement>('.option')];
    return {
      ...{ texts, click },
      /** The names of the checkboxes. */
      options: () => options().map(({ textContent }) => textContent.trim()),
      clickOption: async (name: string) => {
        options()
          .find(({ textContent }) => textContent.trim() === name)
          ?.click();
        await fixture.whenStable();
      },
      /** How many areas, and how many marks of players the drawing has. */
      mechanics: () =>
        ['.areas g', '.mark'].map(
          (selector) => page.querySelectorAll(`app-room-plan .plan ${selector}`).length,
        ),
      /** Whether each ring around a player who carries something is the one of the chosen player. */
      rings: () =>
        [...page.querySelectorAll('app-room-plan .plan .carried')].map(({ classList }) =>
          classList.contains('chosen'),
        ),
      address: () => decodeURIComponent(TestBed.inject(Router).url),
      clickOnDrawing: async (id: string) => {
        const marks = fixture.debugElement.query(By.directive(UnitMarks));
        (marks.componentInstance as UnitMarks).clicked.emit(id);
        await fixture.whenStable();
      },
      label: page.querySelector('[role=img]')?.getAttribute('aria-label'),
      isBig: page.querySelector('app-replay-stage')?.classList.contains('big'),
      stage: page.querySelector('app-replay-stage'),
      time: () => texts('.time')[0],
      /** The name below the time, and the number of phases on the line of the slider. */
      phases: () => [...texts('.names .current'), page.querySelectorAll('.slider .phase').length],
      /** Where each sign on the drawing is. */
      signs: () =>
        [...page.querySelectorAll<HTMLElement>('app-unit-marks app-unit-sign')].map(
          ({ style, className }) =>
            [className, ...['--left', '--top'].map((name) => style.getPropertyValue(name))].join(
              ' ',
            ),
        ),
      markers: () => page.querySelectorAll('app-unit-marks app-marker-sign').length,
      /** Where the deaths are on the line of the slider, in percent. */
      deaths: () =>
        [...page.querySelectorAll<HTMLElement>('.slider app-unit-sign')].map(({ style }) =>
          Math.round(Number.parseFloat(style.left)),
        ),
      pressed: () =>
        [...page.querySelectorAll('[aria-pressed=true]')].map(({ textContent }) =>
          textContent.trim().split(' ', 1).join(),
        ),
      /** Plays the replay for this many milliseconds. */
      play: async (milliseconds: number) => {
        await click('.play');
        vi.advanceTimersByTime(milliseconds);
        await fixture.whenStable();
      },
      slideTo: async (time: number) => {
        const slider = page.querySelector<HTMLInputElement>('[type=range]');
        if (slider) {
          slider.valueAsNumber = time;
          slider.dispatchEvent(new Event('input'));
        }
        await fixture.whenStable();
      },
    };
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows everybody at the pull', async () => {
    const page = await render();
    expect(page.label).toBe('The room of Frost Warden, 100 by 50 yards');
    expect(page.time()).toBe('0:00 / 1:00');
    // As before its first hit.
    expect(page.texts('.bosses li')).toEqual(['Frost Warden 90%']);
    expect(page.texts('app-raid-list h3 + p')).toEqual(['2 of 2 alive']);
    expect(page.texts('app-raid-list li')).toEqual([
      'Ilvara Dawnwhisper Mage 100% has cast Arcane Intellect',
      'Morthan Duskweaver Warlock 100%',
    ]);
    // The log first shows the warlock a second later, at 20 80. Until then, it comes from the raid.
    expect(page.signs()).toEqual(['sign boss 50 50', 'sign player 10 80', 'sign player 15.75 80']);
    expect(page.deaths()).toEqual([33]);
  });

  it('plays the fight', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const page = await render();
    await page.play(2000);
    expect(page.time()).toBe('0:02 / 1:00');
    expect(page.signs()[1]).toBe('sign player 10 60');
    expect(page.address()).toBe('/');
  });

  it('shows who is dead, and what is left of the others', async () => {
    const page = await render('?at=20');
    expect(page.texts('.bosses li')).toEqual(['Frost Warden 80%']);
    expect(page.texts('app-raid-list h3 + p')).toEqual(['1 of 2 alive']);
    expect(page.texts('app-raid-list li')).toEqual([
      'Ilvara Dawnwhisper Mage 50%',
      'Morthan Duskweaver Warlock Dead',
    ]);
    expect(page.signs()).toEqual([
      'sign player dead 20 80',
      'sign boss guess 50 50',
      'sign player guess 10 40',
    ]);
  });

  it('shows what everybody casts, also on the drawing for the boss and the chosen player', async () => {
    const page = await render('?at=31', [
      ...EVENTS.slice(0, -4),
      at(130, castStart(boss)),
      at(130.5, castStart(mage)),
      at(131, cast(warlock, {}, { spell: '17877,"Shadowburn",32' })),
      at(132, cast(mage, {}, { spell: FROSTBOLT })),
      at(133, cast(boss, {}, { spell: FROSTBOLT })),
    ]);
    expect(page.texts('.bosses li')).toEqual(['Frost Warden 80% casting Frostbolt']);
    expect(page.texts('app-raid-list li')).toEqual([
      'Ilvara Dawnwhisper Mage 50% casting Frostbolt',
      'Morthan Duskweaver Warlock 90% has cast Shadowburn',
    ]);
    expect(page.texts('app-unit-marks app-cast-bar')).toEqual(['casting Frostbolt']);
    await page.click('app-raid-list li button', 1);
    expect(page.texts('app-unit-marks app-cast-bar')).toEqual([
      'casting Frostbolt',
      'has cast Shadowburn',
    ]);
  });

  it.each([
    [10, false],
    [11, true],
  ])('knows that a raid of %i players needs more room: %s', async (count, isBig) => {
    const raid = Array.from({ length: count }, (_, index) =>
      at(100, combatantInfo(`Player-5001-0A0A0A${(index + 10).toString()}`, 1482)),
    );
    const page = await render('', [...raid, at(110, hit(boss, unit(IMP)))]);
    expect(page.texts('app-raid-list li')).toHaveLength(count);
    expect(page.isBig).toBe(isBig);
  });

  it('has the health of the friends of the raid next to the one of the bosses', async () => {
    const page = await render('?at=30', [
      ...EVENTS,
      at(155, heal(mage, unit(OTHER_BOSS, '0xa18'), {}, { health: 300 })),
    ]);
    expect(page.texts('.bosses li')).toEqual(['Frost Warden 80%', 'Ice Queen Not seen']);
    expect(page.texts('.signs li')).toContain('Friend');
  });

  it.each([
    ['the time in the address', '?at=2.5&from=10&to=20', '0:02 / 1:00'],
    ['the end of the fight', '?at=60.5', '1:00 / 1:00'],
    ['the part of the fight that the visitor chose', '?from=10&to=20', '0:10 / 1:00'],
    ['the pull if the time is after the fight', '?at=60.6', '0:00 / 1:00'],
    ['the pull if the time is before the fight', '?at=-1', '0:00 / 1:00'],
    ['the pull if the time is no number', '?at=x', '0:00 / 1:00'],
  ])('starts at %s', async (_, address, time) => {
    const page = await render(address);
    expect(page.time()).toBe(time);
    expect(page.address()).toBe(`/${address}`);
  });

  it('does not change the address before the visitor does something', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    const page = await render('?from=10');
    await vi.advanceTimersByTimeAsync(400);
    expect(page.address()).toBe('/?from=10');
  });

  it('keeps the time in the address as soon as it no longer changes', async () => {
    const page = await render('?from=10');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    // Each of them only ends while the time moves.
    void page.slideTo(30_000.4);
    await vi.advanceTimersByTimeAsync(290);
    void page.slideTo(31_234.6);
    await vi.advanceTimersByTimeAsync(290);
    expect(page.address()).toBe('/?from=10');
    await vi.advanceTimersByTimeAsync(20);
    expect(page.address()).toBe('/?from=10&at=31.235');
    expect(page.time()).toBe('0:31 / 1:00');
    vi.useRealTimers();
    await goBack();
    expect(page.address()).toBe('/start');
  });

  it('chooses a player on the list, and nobody with another click', async () => {
    const page = await render('?by=player&from=10');
    await page.click('app-raid-list li button', 1);
    expect(page.address()).toBe(`/?from=10&player=${WARLOCK}`);
    expect(page.pressed()).toEqual(['Morthan']);
    expect(page.texts('app-unit-marks span.first')).toEqual(['Morthan']);
    await page.click('app-raid-list li button', 0);
    expect(page.address()).toBe(`/?from=10&player=${MAGE}`);
    expect(page.pressed()).toEqual(['Ilvara']);
    await page.click('app-raid-list li button', 0);
    expect(page.address()).toBe('/?from=10');
    expect(page.pressed()).toEqual([]);
  });

  it('chooses a player on the drawing, which the back button does not undo', async () => {
    const page = await render('?at=5');
    await page.clickOnDrawing(WARLOCK);
    expect(page.address()).toBe(`/?at=5&player=${WARLOCK}`);
    expect(page.pressed()).toEqual(['Morthan']);
    await goBack();
    expect(page.address()).toBe('/start');
  });

  it('chooses the boss like a player, but only one of both', async () => {
    const page = await render('?at=5');
    await page.click('.bosses button');
    expect(page.address()).toBe(`/?at=5&boss=${BOSS}`);
    expect(page.pressed()).toEqual(['Frost']);
    expect(page.signs()[0]).toMatch(/^sign boss .*chosen/);
    await page.click('app-raid-list li button', 1);
    expect(page.address()).toBe(`/?at=5&player=${WARLOCK}`);
    expect(page.pressed()).toEqual(['Morthan']);
    await page.clickOnDrawing(BOSS);
    expect(page.address()).toBe(`/?at=5&boss=${BOSS}`);
    await page.click('.bosses button');
    expect(page.address()).toBe('/?at=5');
    expect(page.pressed()).toEqual([]);
  });

  it('prefers the player if the address also has a boss', async () => {
    const page = await render(`?boss=${BOSS}&player=${MAGE}`);
    expect(page.pressed()).toEqual(['Ilvara']);
  });

  it('lists what the chosen player did so far', async () => {
    const page = await render(`?at=1.9&player=${MAGE}`);
    expect(page.texts('app-output-list h3')).toEqual(['Damage done by Ilvara Dawnwhisper']);
    expect(page.texts('app-output-list p')).toEqual(['No damage so far.']);
    await page.slideTo(5000);
    expect(page.texts('app-output-list tr')).toEqual([
      'AbilityDamagePer secondShare',
      'Frostbolt 20040.0100.0%',
      'Total20040.0',
    ]);
    await page.slideTo(2000);
    expect(page.texts('app-output-list tbody td')).toEqual(['100', '50.0', '100.0%']);
  });

  it('lists the healing of a healer', async () => {
    const page = await render(`?at=60&player=${WARLOCK}`, [
      ...EVENTS,
      at(155, heal(warlock, mage, { amount: 1200 })),
    ]);
    expect(page.texts('app-output-list h3')).toEqual(['Healing done by Morthan Duskweaver']);
    expect(page.texts('app-output-list tbody tr')).toEqual(['Heal 1,20020.0100.0%']);
  });

  it('lists what the chosen boss did so far', async () => {
    const page = await render(`?at=20&boss=${BOSS}`);
    expect(page.texts('app-output-list h3')).toEqual(['Damage done by Frost Warden']);
    expect(page.texts('app-output-list tbody tr')).toEqual(['Frostbolt 1005.0100.0%']);
  });

  it.each(['', '?player=x', `?boss=${IMP}`])(
    'has no list if nobody of the replay is chosen: "%s"',
    async (address) => {
      const page = await render(address);
      expect(page.texts('app-output-list')).toEqual([]);
    },
  );

  it('does not let the visitor choose a friend, which does nothing', async () => {
    const page = await render('', [
      ...EVENTS,
      at(155, heal(mage, unit(OTHER_BOSS, '0xa18'), {}, { health: 300 })),
    ]);
    expect(page.texts('.bosses button')).toEqual(['Frost Warden 90%']);
  });

  it('gives the place of both panels to the drawing, and still does for the next try', async () => {
    const page = await render();
    /** Whether the drawing has the place of the panels, and whether the journal is open. */
    const layout = () =>
      ['minimized', 'journal'].map((name) => page.stage?.classList.contains(name));
    const [raid, journal] = ['raid', 'journal'].map(
      (name) => () => page.click(`app-${name}-list app-panel-heading button`),
    ) as [() => Promise<void>, () => Promise<void>];
    expect(layout()).toEqual([false, true]);
    await raid();
    expect(page.texts('app-raid-list li')).toEqual([]);
    expect(layout()).toEqual([false, true]);
    expect(page.texts('.strip')).toEqual([]);
    await journal();
    expect(page.texts('app-journal-list li')).toEqual([]);
    expect(layout()).toEqual([true, false]);
    expect(page.texts('.strip h3')).toEqual(['Raid', 'Journal']);
    const { isRaidMinimized, isJournalMinimized } = TestBed.inject(ReplayLayout);
    expect([isRaidMinimized(), isJournalMinimized()]).toEqual([true, true]);
    await raid();
    expect(layout()).toEqual([false, false]);
  });

  it('has a journal, which goes to a time of the replay', async () => {
    const [encounter, auraId] = findCarried();
    const mark = at(110, aura('APPLIED', boss, mage, auraId));
    const page = await render('', [...EVENTS.slice(0, -3), mark, ...EVENTS.slice(-3)], encounter);
    // It would say so if it did not know the boss.
    expect(page.texts('app-journal-list p')).toEqual([]);
    expect(page.texts('app-journal-list li')).toEqual([
      '0:10 Arcane Intellect on Ilvara',
      '0:20 Frostbolt from Frost Warden killed Morthan',
    ]);
    await page.click('app-journal-list li button');
    expect(page.time()).toBe('0:07 / 1:00');
  });

  it('names everybody if the visitor wants that', async () => {
    const page = await render('?at=5');
    expect(page.texts('app-unit-marks span')).toEqual(['Frost Warden']);
    await page.clickOption('All names');
    expect(page.texts('app-unit-marks span')).toEqual([
      ...['Frost Warden', 'Imp', 'Ilvara', 'Morthan'],
    ]);
  });

  it('explains its signs', async () => {
    const page = await render();
    expect(page.texts('.signs li')).toEqual([
      'Player, emptier with less health',
      'Enemy, with its tip at the front',
      'Dead',
      'Place not certain',
      'Cast, full when it is done',
      'Target of the cast',
    ]);
  });

  it('explains only the resources that somebody has', async () => {
    const page = await render('', [
      at(101, cast(warlock, { power: '3,10,100,0' })),
      at(102, cast(mage, { power: '0,10,100,0' })),
    ]);
    expect(page.texts('.signs li').slice(-2)).toEqual(['Mana', 'Energy']);
  });

  it('shows the raid markers of this room, as long as they are there', async () => {
    const page = await render('', [
      at(100, placeMarker(0, 10, 10)),
      at(100, placeMarker(1, 500, 500)),
      at(110, placeMarker(2, 20, 20)),
      at(120, removeMarker(0)),
    ]);
    const counts: number[] = [];
    for (const time of [0, 9999, 10_000, 19_999, 20_000, 60_500]) {
      await page.slideTo(time);
      counts.push(page.markers());
    }
    expect(counts).toEqual([1, 1, 2, 2, 1, 1]);
    expect(page.texts('.signs li')).toContain('Raid marker');
  });

  it('does not explain raid markers that are all in other rooms', async () => {
    const page = await render('', [at(100, placeMarker(1, 500, 500))]);
    expect(page.markers()).toBe(0);
    expect(page.texts('.signs li')).not.toContain('Raid marker');
  });

  it('shows the mechanics of a boss that the site knows, until the visitor hides them', async () => {
    const [encounter, poolId, hitId] = findPool();
    const pool = unit('Creature-0-5001-3052-41-250009-00004D5E72');
    const attack = { spell: `${hitId.toString()},"Attack",32` };
    const page = await render(
      `?at=11&player=${MAGE}`,
      [
        ...EVENTS.slice(0, -3),
        at(110, aura('APPLIED', pool, pool, poolId)),
        at(110, cast(pool, { x: 20, y: 30 })),
        at(110.5, hit(pool, mage, {}, attack)),
      ],
      encounter,
    );
    expect(page.options()).toEqual(['All names', 'Show mechanics']);
    // The area has an icon, and the player has rays.
    expect(page.mechanics()).toEqual([1, 2]);
    expect(page.texts('app-mechanic-legend li')).toEqual(['Hurts whoever stands in it', 'Is hit']);
    const others = () => [page.time(), page.address(), page.pressed(), page.signs()];
    const before = others();
    await page.clickOption('Show mechanics');
    expect(page.mechanics()).toEqual([0, 0]);
    expect(page.texts('app-mechanic-legend li')).toEqual([]);
    expect(others()).toEqual(before);
    await page.clickOption('Show mechanics');
    expect(page.mechanics()).toEqual([1, 2]);
    await page.slideTo(12_000);
    expect(page.mechanics()).toEqual([1, 1]);
  });

  it('shows the phases of a boss that the site knows, also without the mechanics', async () => {
    const [encounter, auraId, first, second] = findPhase();
    const change = at(130, aura('APPLIED', boss, boss, auraId));
    const page = await render('?at=29', [...EVENTS.slice(0, -1), change], encounter);
    expect(page.phases()).toEqual([first, 2]);
    await page.slideTo(30_000);
    expect(page.phases()).toEqual([second, 2]);
  });

  it('has no phases of other bosses', async () => {
    const page = await render();
    expect(page.phases()).toEqual([0]);
    expect(page.texts('.names')).toEqual([]);
  });

  it('knows which of the players who carry something the visitor chose', async () => {
    const [encounter, auraId] = findCarried();
    const auras = [mage, warlock].map((player) => at(110, aura('APPLIED', boss, player, auraId)));
    const page = await render('?at=11', [...EVENTS.slice(0, -3), ...auras], encounter);
    expect(page.rings()).toEqual([false, false]);
    await page.clickOnDrawing(WARLOCK);
    expect(page.rings()).toEqual([true, false]);
    await page.clickOnDrawing(MAGE);
    expect(page.rings()).toEqual([false, true]);
  });

  it.each([
    ['of other bosses', 3999],
    ['that did not happen', findPool()[0]],
  ])('does not offer mechanics %s', async (_, encounter) => {
    const page = await render('?at=20', EVENTS, encounter);
    expect(page.options()).toEqual(['All names']);
    expect(page.texts('app-mechanic-legend, app-mechanic-marks')).toEqual([]);
  });
});

/** Finds a boss with something on the ground: the IDs of the encounter, of its aura, and of its damage. */
function findPool(): [encounter: number, aura: number, hit: number] {
  for (const [encounter, { mechanics }] of KNOWN_BOSSES) {
    for (const { signal, hits = [], areas } of mechanics) {
      const [auraId, hitId] = [signal?.spells[0], hits[0]];
      if (signal?.kind === 'ground' && areas && auraId && hitId) {
        return [encounter, auraId, hitId];
      }
    }
  }
  throw new Error('No boss has something on the ground');
}

/**
 * Finds a boss with a phase that starts with an aura, and that does not have the name of its phase at the pull: the
 * IDs of the encounter and of the aura, and the names of both phases.
 */
function findPhase(): [encounter: number, aura: number, first: string, second: string] {
  for (const [encounter, { phases = [] }] of KNOWN_BOSSES) {
    const first = phases.find(({ start }) => !start);
    for (const { name, start } of phases) {
      if (first && name !== first.name && start?.kind === 'auraStart') {
        return [encounter, start.spell, first.name, name];
      }
    }
  }
  throw new Error('No boss has a phase that starts with an aura');
}

/** Finds a boss with something that players carry: the IDs of the encounter and of its aura. */
function findCarried(): [encounter: number, aura: number] {
  for (const [encounter, { mechanics }] of KNOWN_BOSSES) {
    for (const { signal } of mechanics) {
      const auraId = signal?.spells[0];
      if (signal?.kind === 'aura' && signal.on === 'player' && auraId) {
        return [encounter, auraId];
      }
    }
  }
  throw new Error('No boss has something that players carry');
}
