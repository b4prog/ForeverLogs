import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  at,
  aura,
  BOSS,
  combatantInfo,
  debuff,
  hit,
  KILL,
  MAGE,
  OTHER_BOSS,
  shield,
  START,
  unit,
  WARLOCK,
  WOLF,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { creatureId } from '../combat-log/unit';
import { AuraMeter } from './aura-meter';
import { type AuraView, BUFFS, DEBUFFS } from './aura-view';

describe('AuraMeter', () => {
  const [mage, warlock, wolf] = [unit(MAGE), unit(WARLOCK), unit(WOLF, '0x1112')];
  const [boss, otherBoss] = [unit(BOSS), unit(OTHER_BOSS)];
  const [frostWarden, iceQueen] = [creatureId(BOSS), creatureId(OTHER_BOSS)];
  const RAID = [at(100, combatantInfo(MAGE, 1482)), at(100, combatantInfo(WARLOCK, 1490))];

  /** What happens in a kill that takes 60 seconds. */
  const EVENTS = [
    ...RAID,
    at(101, `SPELL_SUMMON,${warlock},${wolf},883,"Call Pet",1`),
    // Buffs of the raid.
    at(110, aura('APPLIED', mage, mage)),
    at(120, aura('APPLIED', mage, warlock)),
    at(125, aura('REFRESH', mage, warlock)),
    at(130, aura('APPLIED', mage, wolf)),
    at(130, shield('APPLIED', warlock, warlock, 300)),
    at(140, aura('REMOVED', mage, mage)),
    at(142, shield('REMOVED', warlock, warlock, 0)),
    at(145, aura('REMOVED', mage, wolf)),
    // Debuffs of the enemies.
    at(110, debuff('APPLIED', mage, boss)),
    at(120, debuff('APPLIED_DOSE', mage, boss, 2)),
    at(130, debuff('APPLIED', warlock, otherBoss)),
    at(150, debuff('REMOVED', mage, boss)),
    // The game still sees them at the end.
    at(159, hit(mage, boss)),
    at(159, hit(mage, otherBoss)),
    // What the enemies cast.
    at(115, debuff('APPLIED', boss, mage)),
    at(121, debuff('REMOVED', boss, mage)),
    at(130, aura('APPLIED', otherBoss, boss)),
    at(136, aura('REMOVED', otherBoss, boss)),
  ].sort();

  async function render(view: AuraView, address = '', events = EVENTS) {
    const { fight } = readFight(at(100, START), ...events, at(160, KILL));
    const chosen = signal(view);

    @Component({
      imports: [AuraMeter],
      template: '<app-aura-meter [fight]="fight" [view]="view()" />',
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
    const texts = (parent: ParentNode, selector: string) =>
      [...parent.querySelectorAll(selector)].map(read);
    return {
      heading: () => texts(page, 'h2'),
      address: () => decodeURIComponent(TestBed.inject(Router).url),
      titles: () => texts(page, 'thead th'),
      rows: () =>
        [...page.querySelectorAll('tbody tr:not(.timeline)')].map((row) => texts(row, 'th, td')),
      /** When each row was there, for those who do not see it. */
      timelines: () =>
        [...page.querySelectorAll('tbody input')].map((strip) => strip.getAttribute('aria-label')),
      /** The sides of the chosen part of the fight on the first of the timelines, in percent. */
      sides: () => {
        const [before, after] = page.querySelectorAll<HTMLElement>('tbody .outside');
        return [100 - parseFloat(before?.style.right ?? ''), parseFloat(after?.style.left ?? '')];
      },
      colors: () =>
        [...page.querySelectorAll<SVGElement>('tbody app-time-strip svg')].map(
          ({ style }) => style.color,
        ),
      note: () => texts(page, '.note'),
      region: () => page.querySelector('[role=region]')?.getAttribute('aria-label'),
      /** The side of the auras, and what the rows are. */
      current: () => texts(page, '[aria-current]'),
      groups: () =>
        [...page.querySelectorAll('[role=group]')].map((group) => group.getAttribute('aria-label')),
      links: () => texts(page, 'tbody a'),
      status: () => texts(page, '[role=status]'),
      chart: () => texts(page, 'figcaption b'),
      /** The highest value of the chart. */
      highest: () => page.querySelector('.plot')?.getAttribute('aria-label'),
      options: () => [...page.querySelectorAll('select')].map((select) => texts(select, 'option')),
      chosen: () =>
        [...page.querySelectorAll('select')].flatMap(({ selectedOptions }) =>
          [...selectedOptions].map(read),
        ),
      show: async (other: AuraView) => {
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

  it('has an icon for each buff', async () => {
    const page = await render(BUFFS);
    expect(document.querySelectorAll('.name app-spell-icon')).toHaveLength(page.rows().length);
  });

  it('shows the buffs of the raid and of its pets', async () => {
    const page = await render(BUFFS);
    expect(page.heading()).toEqual(['Buffs']);
    expect(page.groups()).toEqual(['Buffs on', 'Part of the fight', 'Buffs by']);
    expect(page.current()).toEqual(['The raid', 'Buff']);
    expect(page.region()).toBe('Buffs on the raid');
    expect(page.highest()).toBe('Active buffs: highest at 0:30, with 4');
    expect(page.titles()).toEqual(['Buff', 'Uptime', 'Count', 'Targets']);
    expect(page.rows()).toEqual([
      ['Arcane Intellect', '83.3%', '3', '2'],
      ['Arcane Intellect Greyfang', '25.0%', '1', '1'],
      ['Power Word: Shield', '20.0%', '1', '1'],
    ]);
    expect(page.timelines()).toEqual([
      'Arcane Intellect: 0:10 to 1:00',
      'Arcane Intellect: 0:30 to 0:45',
      'Power Word: Shield: 0:30 to 0:42',
    ]);
    expect(page.note()).toEqual([
      'Uptime is how much of the time at least one was active. The count has each time that it was applied or renewed, and those that were already active at the start.',
    ]);
  });

  it('shows the debuffs of the enemies, with their stacks', async () => {
    const page = await render(DEBUFFS);
    expect(page.heading()).toEqual(['Debuffs']);
    expect(page.current()).toEqual(['Enemies', 'Debuff']);
    expect(page.region()).toBe('Debuffs on enemies');
    expect(page.chart()).toEqual(['Stacks']);
    expect(page.titles()).toEqual([
      'Debuff',
      'Uptime',
      'Count',
      'Targets',
      'Average stacks',
      'Most stacks',
    ]);
    // 10 s with 1 stack and 30 s with 2 on one enemy, and 30 s with 1 on the other.
    expect(page.rows()).toEqual([['Sunder Armor', '83.3%', '3', '2', '1.4', '2']]);
  });

  it('compares players on the chart, which counts the same for each', async () => {
    const page = await render(DEBUFFS, `?compare=${MAGE},${WARLOCK}`);
    // Only the debuff of the mage has more than one stack.
    expect(page.highest()).toBe(
      'Stacks: Ilvara Dawnwhisper highest at 0:20, with 2; Morthan Duskweaver highest at 0:30, with 1',
    );
    await page.show(BUFFS);
    expect(page.highest()).toBe(
      'Active buffs: Ilvara Dawnwhisper highest at 0:10, with 1; Morthan Duskweaver highest at 0:30, with 3',
    );
  });

  it('leaves the stacks of an aura empty if it does not have any', async () => {
    const other = at(
      105,
      debuff('APPLIED', mage, boss).replace('11597,"Sunder Armor"', '1,"Mark"'),
    );
    const page = await render(DEBUFFS, '', [...EVENTS, other].sort());
    expect(page.rows()).toEqual([
      ['Mark', '91.7%', '1', '1', '', ''],
      ['Sunder Armor', '83.3%', '3', '2', '1.4', '2'],
    ]);
    // The stacks of different auras do not add up to anything.
    expect(page.chart()).toEqual(['Active debuffs']);
  });

  it('shows the other side, and only keeps the player there', async () => {
    const others = `ability=Arcane Intellect&source=${MAGE}&target=${iceQueen}`;
    const page = await render(BUFFS, `?player=${MAGE}&${others}`);
    await page.follow('Enemies');
    expect(page.address()).toBe(`/?player=${MAGE}&on=enemies`);
    expect(page.current()).toEqual(['Enemies']);
    expect(page.chosen()).toEqual(['Ilvara Dawnwhisper', 'All buffs', 'All targets']);
    await page.follow('The raid');
    expect(page.address()).toBe(`/?player=${MAGE}&on=raid`);
    expect(page.rows()).toEqual([['Arcane Intellect', '50.0%', '1']]);
  });

  it('shows what the enemies cast on themselves and on the raid', async () => {
    const page = await render(BUFFS, '?on=enemies');
    expect(page.region()).toBe('Buffs on enemies');
    expect(page.rows()).toEqual([['Arcane Intellect', '10.0%', '1', '1']]);
    await page.follow('Player');
    // No player cast it, so the table names the enemy who did.
    expect(page.rows()).toEqual([['Ice Queen', '10.0%', '1', '1']]);
    expect(page.links()).toEqual([]);
    await page.show(DEBUFFS);
    await page.follow('The raid');
    expect(page.region()).toBe('Debuffs on the raid by player');
    expect(page.rows()).toEqual([['Ilvara Dawnwhisper Mage', '10.0%', '1']]);
  });

  it('shows the usual side if the address has an unknown one', async () => {
    const page = await render(DEBUFFS, '?on=pets');
    expect(page.current()).toEqual(['Enemies', 'Debuff']);
  });

  it('opens the players who had a buff, then from whom', async () => {
    const page = await render(BUFFS);
    await page.follow('Arcane Intellect');
    expect(page.address()).toBe('/?ability=Arcane Intellect&by=player');
    expect(page.region()).toBe('Buffs on the raid by player, Arcane Intellect');
    // Each of them is the only target.
    expect(page.titles()).toEqual(['Player', 'Uptime', 'Count']);
    expect(page.rows()).toEqual([
      ['Morthan Duskweaver Warlock', '66.7%', '2'],
      ['Ilvara Dawnwhisper Mage', '50.0%', '1'],
    ]);
    expect(page.colors()).toEqual(['var(--warlock)', 'var(--mage)']);
    expect(document.querySelectorAll('.name app-class-icon')).toHaveLength(2);
    await page.follow('Morthan Duskweaver');
    expect(page.address()).toBe(`/?ability=Arcane Intellect&by=source&player=${WARLOCK}`);
    expect(page.rows()).toEqual([['Ilvara Dawnwhisper Mage', '66.7%', '2']]);
    expect(page.links()).toEqual([]);
  });

  it('tells how many targets a player had', async () => {
    const page = await render(BUFFS, '?by=source');
    expect(page.region()).toBe('Buffs on the raid by source');
    expect(page.rows()).toEqual([
      ['Ilvara Dawnwhisper Mage', '83.3%', '4', '3'],
      ['Morthan Duskweaver Warlock', '20.0%', '1', '1'],
    ]);
    await page.show(DEBUFFS);
    await page.follow('Player');
    expect(page.rows()).toEqual([
      ['Ilvara Dawnwhisper Mage', '66.7%', '2', '1', '1.8', '2'],
      ['Morthan Duskweaver Warlock', '50.0%', '1', '1', '', ''],
    ]);
  });

  it('lists the players and the auras by name', async () => {
    const first = [shield('APPLIED', warlock, warlock, 9), debuff('APPLIED', warlock, otherBoss)];
    const page = await render(BUFFS, '', [...first.map((event) => at(105, event)), ...EVENTS]);
    const players = ['All players', 'Ilvara Dawnwhisper', 'Morthan Duskweaver'];
    expect(page.options()).toEqual([
      players,
      ['All buffs', 'Arcane Intellect', 'Arcane Intellect (Greyfang)', 'Power Word: Shield'],
      ['All sources', 'Ilvara Dawnwhisper', 'Morthan Duskweaver'],
    ]);
    await page.show(DEBUFFS);
    expect(page.options()).toEqual([
      players,
      ['All debuffs', 'Sunder Armor'],
      ['All targets', 'Frost Warden', 'Ice Queen'],
    ]);
  });

  it('only counts the part of the fight that the visitor chooses, and shows all the times', async () => {
    const page = await render(BUFFS, '?from=35&to=55');
    expect(page.rows()).toEqual([
      ['Arcane Intellect', '100.0%', '2', '2'],
      ['Arcane Intellect Greyfang', '50.0%', '1', '1'],
      ['Power Word: Shield', '35.0%', '1', '1'],
    ]);
    expect(page.timelines()[0]).toBe('Arcane Intellect: 0:10 to 1:00');
    expect(page.sides()).toEqual([expect.closeTo(58.3, 1), expect.closeTo(91.7, 1)]);
    expect(page.highest()).toBe('Active buffs: highest at 0:30, with 4');
  });

  it('leaves out what was not there in the chosen part of the fight', async () => {
    const page = await render(BUFFS, '?from=50');
    expect(page.rows()).toEqual([['Arcane Intellect', '100.0%', '1', '1']]);
  });

  it.each([
    [BUFFS, '', 'The raid had no buffs in this try.'],
    [BUFFS, '?on=enemies', 'The enemies had no buffs in this try.'],
    [DEBUFFS, '', 'The enemies had no debuffs in this try.'],
    [DEBUFFS, '?on=raid', 'The raid had no debuffs in this try.'],
  ])('says so if there are no $0.id for "$1"', async (view, address, message) => {
    const page = await render(view, address, RAID);
    expect(page.status()).toEqual([message]);
    expect(page.rows()).toEqual([]);
    expect(page.chart()).toEqual([]);
    expect(page.options()).toEqual([]);
    expect(page.groups()).toEqual([`${view.name} on`]);
  });

  it.each([
    [
      BUFFS,
      `?player=${MAGE}&ability=Power Word: Shield&source=${WARLOCK}`,
      'Ilvara Dawnwhisper had no Power Word: Shield from Morthan Duskweaver in this try.',
    ],
    [
      DEBUFFS,
      `?player=${MAGE}&target=${iceQueen}`,
      'Ice Queen had no debuffs from Ilvara Dawnwhisper in this try.',
    ],
    [
      DEBUFFS,
      `?ability=Sunder Armor&target=${frostWarden}&from=52`,
      'Frost Warden had no Sunder Armor in this part of the fight.',
    ],
  ])('says so if there is nothing for the choices: $0.id, "$1"', async (view, address, message) => {
    const page = await render(view, address);
    expect(page.status()).toEqual([message]);
    expect(page.rows()).toEqual([]);
    expect(page.note()).toEqual([]);
  });

  it('keeps the chart if there is only nothing in a part of the fight', async () => {
    const page = await render(DEBUFFS, `?target=${frostWarden}&from=52`);
    expect(page.chart()).toEqual(['Stacks']);
  });
});
