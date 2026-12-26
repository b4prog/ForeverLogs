import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  at,
  BOSS,
  cast,
  castFailed,
  castStart,
  combatantInfo,
  debuff,
  dispel,
  FROSTBOLT,
  interrupt,
  KILL,
  MAGE,
  OTHER_BOSS,
  START,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { creatureId } from '../combat-log/unit';
import { ActionMeter } from './action-meter';
import { type ActionView, CASTS, DISPELS, INTERRUPTS } from './action-view';

const FIREBALL = '133,"Fireball",4';

describe('ActionMeter', () => {
  const [mage, warlock] = [unit(MAGE), unit(WARLOCK)];
  const [boss, otherBoss] = [unit(BOSS), unit(OTHER_BOSS)];
  const [frostWarden, iceQueen] = [creatureId(BOSS), creatureId(OTHER_BOSS)];
  const RAID = [at(100, combatantInfo(MAGE, 1482)), at(100, combatantInfo(WARLOCK, 1490))];

  /** What happens in a kill that takes 60 seconds. */
  const EVENTS = [
    ...RAID,
    // Casts of the raid.
    at(110, castStart(mage)),
    at(112, cast(mage, {}, { spell: FROSTBOLT, target: boss })),
    at(115, castStart(mage)),
    at(117, castStart(mage, FIREBALL)),
    at(119, cast(mage, {}, { spell: FIREBALL, target: otherBoss })),
    at(120, cast(warlock)),
    at(130, cast(warlock, {}, { target: mage })),
    at(135, cast(warlock, {}, { target: mage })),
    // Only the player who recorded has failed casts.
    at(125, castFailed(mage, 'Not enough mana')),
    at(126, castFailed(mage, 'Out of range')),
    at(136, castFailed(mage, 'Not enough mana', FIREBALL)),
    // Casts of the enemies, which the raid can interrupt.
    at(120, castStart(boss)),
    at(121, interrupt(mage, boss)),
    at(130, castStart(boss)),
    at(132, cast(boss, {}, { spell: FROSTBOLT, target: warlock })),
    at(140, cast(otherBoss, {}, { spell: FIREBALL })),
    // The other way around.
    at(150, castStart(mage)),
    at(151, interrupt(boss, mage)),
    // What the raid and its enemies dispel.
    at(110, debuff('APPLIED', boss, mage)),
    at(114, dispel(warlock, mage)),
    at(114, debuff('REMOVED', boss, mage)),
    at(120, debuff('APPLIED', boss, warlock)),
    at(128, debuff('REMOVED', boss, warlock)),
    at(140, debuff('APPLIED', mage, boss)),
    at(141, dispel(otherBoss, boss)),
    at(141, debuff('REMOVED', mage, boss)),
  ].sort();

  async function render(view: ActionView, address = '', events = EVENTS) {
    const { fight } = readFight(at(100, START), ...events, at(160, KILL));
    const chosen = signal(view);

    @Component({
      imports: [ActionMeter],
      template: '<app-action-meter [fight]="fight" [view]="view()" />',
    })
    class Page {
      protected readonly fight = fight;
      protected readonly view = chosen;
    }

    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '', component: Page }])] });
    const { fixture } = await RouterTestingHarness.create(`/${address}`);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const read = ({ textContent }: Element) => textContent.replace(/\s+/g, ' ').trim();
    const texts = (parent: ParentNode | null, selector: string) =>
      [...(parent?.querySelectorAll(selector) ?? [])].map(read);
    const attributes = (selector: string, name: string) =>
      [...page.querySelectorAll(selector)].map((element) => element.getAttribute(name));
    const table = () => page.querySelector('app-meter-view table');
    const failed = () => page.querySelector('app-failed-casts');
    const rowsOf = (parent: ParentNode | null, selector: string) =>
      [...(parent?.querySelectorAll(`${selector} tr:not(.timeline)`) ?? [])].map((row) =>
        texts(row, 'th, td'),
      );
    return {
      heading: () => texts(page, 'h2'),
      address: () => decodeURIComponent(TestBed.inject(Router).url),
      titles: () => texts(table(), 'thead th'),
      rows: () => rowsOf(table(), 'tbody'),
      total: () => rowsOf(table(), 'tfoot'),
      links: () => texts(table(), 'tbody a'),
      /** When each row did something, for those who do not see it. */
      timelines: () => attributes('app-meter-view tbody input', 'aria-label'),
      /** What each timeline tells about the time that is nearest to the start of the chosen part. */
      readings: () => attributes('app-meter-view tbody input', 'aria-valuetext'),
      colors: () =>
        [...page.querySelectorAll<SVGElement>('app-meter-view tbody app-time-strip svg')].map(
          ({ style }) => style.color,
        ),
      note: () => texts(page, '.note'),
      region: () => attributes('app-meter-view [role=region]', 'aria-label'),
      /** The side, and what the rows are. */
      current: () => texts(page, '[aria-current]'),
      groups: () => attributes('[role=group]', 'aria-label'),
      status: () => texts(page, '[role=status]'),
      /** The highest value of the chart. */
      highest: () => attributes('.plot', 'aria-label'),
      options: () => [...page.querySelectorAll('select')].map((select) => texts(select, 'option')),
      failed: () => ({
        heading: texts(failed(), 'h3'),
        rows: rowsOf(failed(), 'tbody'),
        readings: attributes('app-failed-casts input', 'aria-valuetext'),
      }),
      icons: () => ({
        rows: table()?.querySelectorAll('.name app-spell-icon').length,
        readings: table()?.querySelectorAll('app-time-strip app-spell-icon').length,
        classes: table()?.querySelectorAll('.name app-class-icon').length,
      }),
      /** Reads the first timeline. */
      point: async () => {
        table()?.querySelector('input')?.focus();
        await fixture.whenStable();
      },
      show: async (other: ActionView) => {
        chosen.set(other);
        await fixture.whenStable();
      },
      follow: async (name: string) => {
        const links = [...page.querySelectorAll('a')];
        links.find((link) => read(link) === name)?.click();
        await fixture.whenStable();
      },
    };
  }

  it('compares the casts of players on the chart, or those on them', async () => {
    const page = await render(CASTS, `?compare=${MAGE},${WARLOCK}`);
    expect(page.highest()).toEqual([
      'Casts: Ilvara Dawnwhisper highest at 0:12, with 1; Morthan Duskweaver highest at 0:20, with 1',
    ]);
    await page.follow('Enemies');
    expect(page.highest()).toEqual([
      'Casts: Ilvara Dawnwhisper highest at 0:00, with 0; Morthan Duskweaver highest at 0:32, with 1',
    ]);
  });

  it('has the icons of the classes or of the abilities, which the readings leave out if the rows have them', async () => {
    const page = await render(CASTS, '?by=ability');
    expect(page.icons()).toEqual({ rows: page.rows().length, readings: 0, classes: 0 });
    await page.point();
    expect(page.icons().readings).toBe(0);
    TestBed.resetTestingModule();
    const byPlayer = await render(CASTS);
    const classes = byPlayer.rows().length;
    expect(byPlayer.icons()).toEqual({ rows: 0, readings: 0, classes });
    await byPlayer.point();
    expect(byPlayer.icons()).toEqual({ rows: 0, readings: 1, classes });
  });

  describe('with the casts', () => {
    it('shows how often each player cast something, and when', async () => {
      const page = await render(CASTS);
      expect(page.heading()).toEqual(['Casts']);
      expect(page.groups()).toEqual(['Who casts', 'Part of the fight', 'Casts by']);
      expect(page.current()).toEqual(['The raid', 'Player']);
      expect(page.region()).toEqual(['Casts of the raid by player']);
      expect(page.highest()).toEqual(['Casts: highest at 0:12, with 1']);
      expect(page.titles()).toEqual(['Player', 'Casts', 'Per minute', 'Unfinished']);
      expect(page.rows()).toEqual([
        ['Morthan Duskweaver Warlock', '3', '3.0', '0'],
        ['Ilvara Dawnwhisper Mage', '2', '2.0', '2'],
      ]);
      expect(page.total()).toEqual([['Total', '5', '5.0', '2']]);
      expect(page.colors()).toEqual(['var(--warlock)', 'var(--mage)']);
      expect(page.timelines()).toEqual([
        'Morthan Duskweaver: 0:20, 0:30, 0:35',
        'Ilvara Dawnwhisper: 0:12, 0:15 not finished, 0:19, 0:50 not finished',
      ]);
      expect(page.readings()).toEqual(['0:20 Arcane Intellect', '0:12 Frostbolt on Frost Warden']);
      expect(page.note()).toEqual([
        'Pets and totems are left out. A cast is unfinished if the player moved, died, was interrupted or cast something else.',
      ]);
    });

    it('opens the abilities of a player, then the targets of one', async () => {
      const page = await render(CASTS, '?from=13');
      await page.follow('Ilvara Dawnwhisper');
      expect(page.address()).toBe(`/?from=13&player=${MAGE}&by=ability`);
      expect(page.region()).toEqual(['Casts of the raid by ability, Ilvara Dawnwhisper']);
      expect(page.rows()).toEqual([
        ['Fireball', '1', '1.3', '0'],
        ['Frostbolt', '0', '0.0', '2'],
      ]);
      // The one that is nearest can be in another part of the fight.
      expect(page.readings()).toEqual(['0:19 on Ice Queen', '0:12 on Frost Warden']);
      await page.follow('Fireball');
      expect(page.address()).toBe(`/?from=13&player=${MAGE}&by=target&ability=Fireball`);
      expect(page.rows()).toEqual([['Ice Queen', '1', '1.3']]);
      expect(page.links()).toEqual([]);
      expect(page.readings()).toEqual(['0:19 ']);
    });

    it('leaves out what was not finished if it is about targets, which the log does not have', async () => {
      const page = await render(CASTS, '?by=target');
      expect(page.titles()).toEqual(['Target', 'Casts', 'Per minute']);
      expect(page.rows()).toEqual([
        ['Ilvara Dawnwhisper Mage', '2', '2.0'],
        ['Frost Warden', '1', '1.0'],
        ['Ice Queen', '1', '1.0'],
        ['No target', '1', '1.0'],
      ]);
      expect(page.note()).toEqual(['Pets and totems are left out.']);
      await page.follow('Frost Warden');
      expect(page.address()).toBe(`/?by=player&target=${frostWarden}`);
      expect(page.titles()).toEqual(['Player', 'Casts', 'Per minute']);
      expect(page.timelines()).toEqual(['Ilvara Dawnwhisper: 0:12']);
    });

    it('shows what the enemies cast', async () => {
      const page = await render(CASTS, `?by=player&target=${iceQueen}&ability=Fireball`);
      await page.follow('Enemies');
      expect(page.address()).toBe('/?on=enemies');
      expect(page.current()).toEqual(['Enemies', 'Ability']);
      expect(page.region()).toEqual(['Casts of the enemies by ability']);
      // The one at 0:20 was not finished.
      expect(page.highest()).toEqual(['Casts: highest at 0:32, with 1']);
      expect(page.rows()).toEqual([
        ['Frostbolt', '1', '1.0', '1'],
        ['Fireball', '1', '1.0', '0'],
      ]);
      expect(page.readings()).toEqual(['0:20 by Frost Warden, not finished', '0:40 by Ice Queen']);
      expect(page.note()).toEqual([
        'A cast is unfinished if the enemy died, was interrupted or cast something else.',
      ]);
      await page.follow('Source');
      expect(page.rows()).toEqual([
        ['Frost Warden', '1', '1.0', '1'],
        ['Ice Queen', '1', '1.0', '0'],
      ]);
    });

    it('calls the players the targets of the enemies, next to any other target', async () => {
      const page = await render(CASTS, '?on=enemies&by=player');
      expect(page.current()).toEqual(['Enemies', 'Target']);
      expect(page.region()).toEqual(['Casts of the enemies by target']);
      expect(page.titles()).toEqual(['Target', 'Casts', 'Per minute']);
      expect(page.rows()).toEqual([
        ['Morthan Duskweaver Warlock', '1', '1.0'],
        ['No target', '1', '1.0'],
      ]);
      expect(page.options()[1]).toEqual([
        'All targets',
        'Ilvara Dawnwhisper',
        'Morthan Duskweaver',
        'No target',
      ]);
      await page.follow('No target');
      expect(page.address()).toBe('/?on=enemies&by=ability&player=none');
      expect(page.rows()).toEqual([['Fireball', '1', '1.0']]);
    });

    it('lists the players, the abilities and the targets by name', async () => {
      const page = await render(CASTS);
      expect(page.options()).toEqual([
        ['All players', 'Ilvara Dawnwhisper', 'Morthan Duskweaver'],
        ['All abilities', 'Arcane Intellect', 'Fireball', 'Frostbolt'],
        ['All targets', 'Frost Warden', 'Ice Queen', 'Ilvara Dawnwhisper', 'No target'],
      ]);
    });

    it('does not offer casts without a target because of what was not finished', async () => {
      const events = [
        ...RAID,
        at(110, castStart(mage)),
        at(111, castStart(mage, FIREBALL)),
        at(113, cast(mage, {}, { spell: FIREBALL, target: boss })),
      ];
      const page = await render(CASTS, '', events);
      expect(page.options().slice(1)).toEqual([
        ['All abilities', 'Fireball', 'Frostbolt'],
        ['All targets', 'Frost Warden'],
      ]);
    });

    it('only counts the part of the fight that the visitor chooses, and shows all the times', async () => {
      const page = await render(CASTS, '?from=30&to=50');
      expect(page.rows()).toEqual([['Morthan Duskweaver Warlock', '2', '6.0', '0']]);
      expect(page.total()).toEqual([['Total', '2', '6.0', '0']]);
      expect(page.timelines()).toEqual(['Morthan Duskweaver: 0:20, 0:30, 0:35']);
      expect(page.highest()).toEqual(['Casts: highest at 0:12, with 1']);
    });
  });

  describe('with the interrupts', () => {
    it('shows what the raid interrupted and what it did not', async () => {
      const page = await render(INTERRUPTS);
      expect(page.groups()).toEqual(['Who interrupts', 'Part of the fight', 'Interrupts by']);
      expect(page.current()).toEqual(['The raid', 'Ability']);
      expect(page.highest()).toEqual(['Interrupts: highest at 0:21, with 1']);
      expect(page.titles()).toEqual(['Ability', 'Interrupts', 'Not interrupted']);
      expect(page.rows()).toEqual([['Frostbolt', '1', '1']]);
      expect(page.timelines()).toEqual(['Frostbolt: 0:21, 0:32 not interrupted']);
      expect(page.readings()).toEqual(['0:21 from Frost Warden by Ilvara Dawnwhisper with Kick']);
      expect(page.note()[0]).toMatch(
        /^The log does not tell which spells the raid can interrupt, so/,
      );
    });

    it('only has those that somebody did if it is about players', async () => {
      const page = await render(INTERRUPTS, '?by=player');
      expect(page.titles()).toEqual(['Player', 'Interrupts']);
      expect(page.rows()).toEqual([['Ilvara Dawnwhisper Mage', '1']]);
      expect(page.note()).toEqual([]);
      await page.follow('Ilvara Dawnwhisper');
      expect(page.titles()).toEqual(['Ability', 'Interrupts']);
      expect(page.timelines()).toEqual(['Frostbolt: 0:21']);
    });

    it('only offers the players, although nobody did what the raid missed', async () => {
      const page = await render(INTERRUPTS);
      expect(page.options()[0]).toEqual([
        'All players',
        'Ilvara Dawnwhisper',
        'Morthan Duskweaver',
      ]);
    });

    it('has a row for what the raid only missed', async () => {
      const page = await render(INTERRUPTS, '?from=30');
      expect(page.rows()).toEqual([['Frostbolt', '0', '1']]);
      expect(page.readings()).toEqual(['0:32 from Frost Warden, not interrupted']);
    });

    it('shows whom the enemies interrupted', async () => {
      const page = await render(INTERRUPTS, '?on=enemies');
      expect(page.current()).toEqual(['Enemies', 'Target']);
      expect(page.titles()).toEqual(['Target', 'Interrupts']);
      expect(page.rows()).toEqual([['Ilvara Dawnwhisper Mage', '1']]);
      expect(page.readings()).toEqual(['0:51 Frostbolt by Frost Warden with Kick']);
    });
  });

  describe('with the dispels', () => {
    it('shows what the raid dispelled, how fast, and what it did not', async () => {
      const page = await render(DISPELS);
      expect(page.groups()).toEqual(['Who dispels', 'Part of the fight', 'Dispels by']);
      expect(page.titles()).toEqual(['Ability', 'Dispels', 'Average time', 'Not dispelled']);
      expect(page.rows()).toEqual([['Sunder Armor', '1', '4.0 s', '1']]);
      expect(page.timelines()).toEqual(['Sunder Armor: 0:14, 0:28 not dispelled']);
      expect(page.readings()).toEqual([
        '0:14 from Ilvara Dawnwhisper by Morthan Duskweaver with Cleanse',
      ]);
      expect(page.note()[0]).toMatch(
        /^The average time is .*\. The log does not tell what the raid/,
      );
    });

    it('leaves the average time empty without any dispel', async () => {
      const page = await render(DISPELS, '?by=target');
      expect(page.rows()).toEqual([
        ['Ilvara Dawnwhisper Mage', '1', '4.0 s', '0'],
        ['Morthan Duskweaver Warlock', '0', '', '1'],
      ]);
      await page.follow('Player');
      expect(page.titles()).toEqual(['Player', 'Dispels', 'Average time']);
      expect(page.note()).toEqual(['The average time is how long it took to dispel something.']);
    });

    it('shows what the enemies dispelled', async () => {
      const page = await render(DISPELS, '?on=enemies');
      expect(page.titles()).toEqual(['Ability', 'Dispels']);
      expect(page.rows()).toEqual([['Sunder Armor', '1']]);
      expect(page.options()[1]).toEqual([
        'All targets',
        'Ilvara Dawnwhisper',
        'Morthan Duskweaver',
        'Frost Warden',
      ]);
    });
  });

  it.each([
    [CASTS, '', 'The raid cast nothing in this try.'],
    [CASTS, '?on=enemies', 'The enemies cast nothing in this try.'],
    [INTERRUPTS, '', 'The raid interrupted nothing in this try.'],
    [INTERRUPTS, '?on=enemies', 'The enemies interrupted nothing in this try.'],
    [DISPELS, '', 'The raid dispelled nothing in this try.'],
    [DISPELS, '?on=enemies', 'The enemies dispelled nothing in this try.'],
  ])('says so if there are no $0.id for "$1"', async (view, address, message) => {
    const page = await render(view, address, RAID);
    expect(page.status()).toEqual([message]);
    expect(page.rows()).toEqual([]);
    expect(page.highest()).toEqual([]);
    expect(page.options()).toEqual([]);
    expect(page.groups()).toEqual([view.question]);
    expect(page.failed().heading).toEqual([]);
  });

  it.each([
    [
      CASTS,
      `?player=${MAGE}&ability=Arcane Intellect&target=${frostWarden}`,
      'Ilvara Dawnwhisper did not cast Arcane Intellect on Frost Warden in this try.',
    ],
    [
      CASTS,
      '?target=none&from=40',
      'The raid cast nothing without a target in this part of the fight.',
    ],
    [
      CASTS,
      `?on=enemies&player=${MAGE}&source=${frostWarden}`,
      'Frost Warden cast nothing on Ilvara Dawnwhisper in this try.',
    ],
    [
      INTERRUPTS,
      `?player=${WARLOCK}&ability=Frostbolt&target=${frostWarden}`,
      'Morthan Duskweaver did not interrupt Frostbolt from Frost Warden in this try.',
    ],
    [
      DISPELS,
      `?on=enemies&ability=Sunder Armor&player=${MAGE}`,
      'The enemies did not dispel Sunder Armor from Ilvara Dawnwhisper in this try.',
    ],
  ])('says so if there is nothing for the choices: $0.id, "$1"', async (view, address, message) => {
    const page = await render(view, address);
    expect(page.status()).toEqual([message]);
    expect(page.rows()).toEqual([]);
    expect(page.note()).toEqual([]);
  });

  describe('with the failed casts', () => {
    it('tells why the casts of the player who recorded failed', async () => {
      const page = await render(CASTS);
      expect(page.failed()).toEqual({
        heading: ['Failed casts of Ilvara Dawnwhisper'],
        rows: [
          ['Not enough mana', '2'],
          ['Out of range', '1'],
        ],
        readings: ['0:25 Frostbolt', '0:26 Frostbolt'],
      });
    });

    it('only has those that the visitor chose', async () => {
      const page = await render(CASTS, `?player=${MAGE}&ability=Fireball`);
      expect(page.failed().rows).toEqual([['Not enough mana', '1']]);
      expect(page.failed().readings).toEqual(['0:36 Fireball']);
    });

    it('lets the visitor choose a spell that only failed', async () => {
      const failed = at(127, castFailed(mage, 'Not yet recovered', '2139,"Counterspell",64'));
      const page = await render(CASTS, '?ability=Counterspell', [...EVENTS, failed].sort());
      expect(page.options()[1]).toEqual([
        'All abilities',
        'Arcane Intellect',
        'Counterspell',
        'Fireball',
        'Frostbolt',
      ]);
      expect(page.status()).toEqual(['The raid did not cast Counterspell in this try.']);
      expect(page.failed().rows).toEqual([['Not yet recovered', '1']]);
    });

    it('lets the visitor choose a player even if nobody cast anything', async () => {
      const events = [
        ...RAID,
        // Only this line has the name of the warlock.
        at(120, debuff('APPLIED', boss, warlock)),
        at(125, castFailed(mage, 'Not enough mana')),
      ];
      const page = await render(CASTS, `?player=${WARLOCK}`, events);
      expect(page.status()).toEqual(['Morthan Duskweaver cast nothing in this try.']);
      expect(page.failed().rows).toEqual([]);
    });

    it('only counts the part of the fight that the visitor chose', async () => {
      const page = await render(CASTS, '?from=32&to=40');
      expect(page.failed().rows).toEqual([['Not enough mana', '1']]);
      expect(page.failed().readings).toEqual(['0:36 Fireball']);
    });

    it.each([
      ['another player', CASTS, `?player=${WARLOCK}`],
      ['a target, which the log does not have', CASTS, `?target=${frostWarden}`],
      ['the enemies', CASTS, '?on=enemies'],
      ['the interrupts', INTERRUPTS, ''],
    ])('does not show them for %s', async (_, view, address) => {
      const page = await render(view, address);
      expect(page.rows()).not.toEqual([]);
      expect(page.failed()).toEqual({ heading: [], rows: [], readings: [] });
    });
  });

  it('shows another view of the same try', async () => {
    const page = await render(CASTS, '?on=enemies');
    await page.show(INTERRUPTS);
    expect(page.heading()).toEqual(['Interrupts']);
    expect(page.current()).toEqual(['Enemies', 'Target']);
  });
});
