import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  at,
  BOSS,
  cast,
  combatantInfo,
  hit,
  KILL,
  MAGE,
  NOBODY,
  START,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { goBack } from '../fight/testing/go-back';
import { PlayerReports } from './player-reports';

describe('PlayerReports', () => {
  /** What the log has for the class of a priest, and a node in one of the trees. */
  const [PRIEST, HOLY] = [1487, 105851];

  const PLAYERS = [
    at(100, combatantInfo(WARLOCK, PRIEST, [], WARLOCK, { talents: [[HOLY, 5]] })),
    at(100, combatantInfo(MAGE, 1482)),
    at(101, cast(unit(WARLOCK))),
    at(102, hit(unit(MAGE), unit(BOSS))),
  ];

  async function render(address = '', events = PLAYERS) {
    const { fight } = readFight(at(100, START), ...events, at(160, KILL));

    @Component({
      imports: [PlayerReports],
      template: '<app-player-reports [fight]="fight" />',
    })
    class Page {
      protected readonly fight = fight;
    }

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '', component: Page }])] });
    const { fixture } = await RouterTestingHarness.create(`/${address}`);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const read = ({ textContent }: Element) => textContent.replace(/\s+/g, ' ').trim();
    const links = () => [...page.querySelectorAll<HTMLElement>('nav a')];
    const select = () => page.querySelector('select');
    return {
      text: read(page),
      address: () => TestBed.inject(Router).url,
      groups: () =>
        [...page.querySelectorAll('nav [role=group]')].map((group) => [
          group.getAttribute('aria-label'),
          ...[...group.querySelectorAll('a')].map(read),
        ]),
      icons: () => page.querySelectorAll('nav a app-class-icon').length,
      current: () =>
        links()
          .filter((link) => link.hasAttribute('aria-current'))
          .map(read),
      heading: () => page.querySelector('h3')?.textContent.trim(),
      options: () => [...(select()?.options ?? [])].map(({ text }) => text.trim()),
      selected: () => select()?.selectedOptions[0]?.text.trim(),
      follow: async (name: string) => {
        links()
          .find((link) => read(link).startsWith(name))
          ?.click();
        await fixture.whenStable();
      },
      choose: async (guid: string) => {
        const list = select();
        if (list) {
          list.value = guid;
          list.dispatchEvent(new Event('change'));
        }
        await fixture.whenStable();
      },
      goBack: async () => {
        await goBack();
        await fixture.whenStable();
      },
    };
  }

  it('has a tab for each player, by role', async () => {
    const page = await render();
    expect(page.groups()).toEqual([
      ['Healers', 'Morthan, Priest'],
      ['Others', 'Ilvara, Mage'],
    ]);
    expect(page.icons()).toBe(2);
    expect(page.options()).toEqual(['Morthan Duskweaver', 'Ilvara Dawnwhisper']);
  });

  it('opens the player who recorded the log, or the first one', async () => {
    expect((await render()).heading()).toBe('Morthan Duskweaver');
    const page = await render('', [...PLAYERS, at(103, cast(unit(MAGE, '0x511')))]);
    expect(page.heading()).toBe('Ilvara Dawnwhisper');
    expect(page.current()).toEqual(['Ilvara, Mage']);
    expect(page.selected()).toBe('Ilvara Dawnwhisper');
  });

  it('opens the player that the address has, if there is one', async () => {
    expect((await render(`?player=${MAGE}`)).heading()).toBe('Ilvara Dawnwhisper');
    expect((await render('?player=somebody')).heading()).toBe('Morthan Duskweaver');
  });

  it('changes the player in the address, and only forgets how a table was grouped', async () => {
    const page = await render('?show=players&from=5&by=player');
    await page.follow('Ilvara');
    expect(page.address()).toBe(`/?show=players&from=5&player=${MAGE}`);
    expect(page.heading()).toBe('Ilvara Dawnwhisper');
    expect(page.selected()).toBe('Ilvara Dawnwhisper');
    await page.goBack();
    expect(page.heading()).toBe('Morthan Duskweaver');
  });

  it('also has a list, for a screen without room for the tabs', async () => {
    const page = await render('?show=players&by=ability');
    await page.choose(MAGE);
    expect(page.address()).toBe(`/?show=players&player=${MAGE}`);
    expect(page.heading()).toBe('Ilvara Dawnwhisper');
    expect(page.current()).toEqual(['Ilvara, Mage']);
  });

  it('says so if the log names nobody', async () => {
    const page = await render('', [
      at(100, combatantInfo(MAGE, 1482)),
      at(101, `PARTY_KILL,${NOBODY},${unit(BOSS)},0`),
    ]);
    expect(page.text).toContain('The log does not name any player of this try.');
    expect(page.groups()).toEqual([]);
  });
});
