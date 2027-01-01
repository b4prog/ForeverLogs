import { PlatformLocation } from '@angular/common';
import { MOCK_PLATFORM_LOCATION_CONFIG } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { packFight } from '../combat-log/pack-fight';
import { at, BOSS, hit, KILL, MAGE, START, unit, WIPE } from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { summarize } from '../library/stored-log';
import { writeSharedLog } from '../share/shared-log';
import { Viewer } from './viewer';
import { configureViewer } from './viewer.config';

describe('Viewer', () => {
  const zone = 'ZONE_CHANGE,3052,"The Deeps",243';
  const wound = hit(unit(MAGE), unit(BOSS), { health: 420 }, { amount: 250 });
  const wipe = readFight(at(0, zone), at(60, START), at(90, wound), at(120, WIPE));
  const kill = readFight(at(0, zone), at(300, START), at(365, KILL));
  const night = [wipe, kill].map(({ fight }) => summarize(fight));
  const single = night.slice(0, 1).map((fight) => ({ ...fight, numbers: { number: 5 } }));

  /** Opens a shared file with these fights, at an address after the `#`. */
  async function open(fights: typeof night, hash = '', packed?: ArrayBuffer[]) {
    const packedFights = packed ?? (await Promise.all([wipe, kill].map(packFight)));
    const shared = writeSharedLog({ startTime: 1, fileSize: 1, fights }, packedFights);
    const file = new DOMParser().parseFromString(shared.join(''), 'text/html');
    TestBed.configureTestingModule({
      providers: [
        configureViewer(file).providers,
        {
          provide: MOCK_PLATFORM_LOCATION_CONFIG,
          useValue: { startUrl: `file:///downloads/night.html${hash}` },
        },
      ],
    });
    const fixture = TestBed.createComponent(Viewer);
    TestBed.inject(Router).initialNavigation();
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const text = (element: Element | null) => element?.textContent.replace(/\s+/g, ' ').trim();
    return {
      heading: () => text(page.querySelector('h1')),
      title: () => TestBed.inject(Title).getTitle(),
      hash: () => TestBed.inject(PlatformLocation).hash,
      damage: () => text(page.querySelector('app-fight-meter tfoot td')),
      message: () => text(page.querySelector('main p:not(.lead)')),
      back: () => text(page.querySelector('.back')),
      canShare: () => page.querySelector('app-share-button') !== null,
      /** The links of the header. */
      links: () =>
        [...page.querySelectorAll('nav[aria-label=Main] a')].map((link) => [
          text(link),
          link.getAttribute('href'),
        ]),
      async follow(name: string) {
        const links = [...page.querySelectorAll('a')];
        links.find((link) => text(link) === name)?.click();
        await fixture.whenStable();
      },
    };
  }

  it('opens the list of the tries, which leads to each of them and back', async () => {
    const viewer = await open(night);
    expect(viewer.heading()).toBe('The Deeps');
    expect(viewer.hash()).toBe('#/logs/1');
    expect(viewer.back()).toBeUndefined();
    await viewer.follow('Try 1');
    expect(viewer.heading()).toBe('Frost Warden, try 1');
    expect(viewer.damage()).toBe('250');
    expect(viewer.back()).toBe('Back to The Deeps');
    await viewer.follow('Kill');
    expect(viewer.heading()).toBe('Frost Warden, kill');
    await viewer.follow('Back to The Deeps');
    expect(viewer.heading()).toBe('The Deeps');
  });

  it('opens the only try, as it is called in its log', async () => {
    const viewer = await open(single);
    expect(viewer.heading()).toBe('Frost Warden, try 5');
    expect(viewer.title()).toBe('Frost Warden, try 5, damage done - ForeverLogs');
    expect(viewer.damage()).toBe('250');
    expect(viewer.back()).toBeUndefined();
  });

  it('has a link to the site, and nothing that only the site can do', async () => {
    const viewer = await open(night);
    expect(viewer.links()).toEqual([
      ['Analyze your own logs', 'https://b4prog.github.io/ForeverLogs/'],
    ]);
    expect(viewer.canShare()).toBe(false);
    await viewer.follow('Try 1');
    expect(viewer.canShare()).toBe(false);
  });

  it.each(['#/', '#/guide', '#/logs/2', '#/logs/1/2', '#/logs/1/last'])(
    'opens what somebody shared at the address %s, which the file does not have',
    async (hash) => {
      const viewer = await open(night, hash);
      expect(viewer.heading()).toBe('The Deeps');
    },
  );

  it('opens a try at its address, as after a reload', async () => {
    const viewer = await open(night, '#/logs/1/1?show=deaths');
    expect(viewer.title()).toBe('Frost Warden, kill, deaths - ForeverLogs');
  });

  it('tells what to do if the file is damaged', async () => {
    const viewer = await open(single, '', [new ArrayBuffer(8)]);
    expect(viewer.heading()).toBe('Frost Warden, try 5');
    expect(viewer.message()).toBe(
      'This browser could not open the try. Open the file in a newer browser. ' +
        'If that does not help either, the file is damaged: ask for it again.',
    );
  });

  it('does not start without a log', () => {
    const page = new DOMParser().parseFromString('', 'text/html');
    expect(() => configureViewer(page)).toThrow('This page does not have a log');
  });
});
