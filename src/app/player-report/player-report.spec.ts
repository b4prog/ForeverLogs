import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import {
  at,
  aura,
  BOSS,
  cast,
  combatantInfo,
  death,
  debuff,
  heal,
  hit,
  KILL,
  MAGE,
  START,
  unit,
  WARLOCK,
} from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { KNOWN_BOSSES } from '../mechanics/known-bosses';
import type { Check } from '../player-analysis/check';
import { WELL_FED } from '../player-analysis/consumables';
import { FightRecord } from '../player-analysis/fight-record';
import { KNOWN_SPECS } from '../player-analysis/known-specs';
import type { Spec } from '../player-analysis/spec';
import { after, inventRaid } from '../player-analysis/testing/invented-raid';
import { SpellIcon } from '../spell-icon/spell-icon';
import { PlayerReport } from './player-report';

const [mage, boss] = [unit(MAGE), unit(BOSS)];
const SUNDER_ARMOR = { name: 'Sunder Armor', ids: [11597] };
const ARCANE_INTELLECT = { name: 'Arcane Intellect', ids: [10157] };
const FIRE_BLAST = { name: 'Fire Blast', ids: [2136] };

const CURSE: Check = { kind: 'uptime', aura: SUNDER_ARMOR, on: 'enemy', advice: 'Renew it.' };
const ARMOR: Check = { kind: 'uptime', aura: ARCANE_INTELLECT, on: 'player', advice: 'Keep it.' };
const BLAST: Check = {
  kind: 'use',
  ability: FIRE_BLAST,
  cooldown: { seconds: 60 },
  advice: 'Use it.',
};
const OVERHEALING: Check = { kind: 'overhealing', isInfo: true, advice: 'Some is normal.' };

const SPEC: Spec = {
  playerClass: 'Mage',
  tree: 'Frost',
  role: 'damage',
  isMelee: false,
  checks: [ARMOR, OVERHEALING, BLAST, CURSE],
};

/** The mage has talents, ate and drank a flask. The buff was there for 80% of the time, and the debuff for half of it. */
const EVENTS = [
  after(0, combatantInfo(MAGE, 1482, [WELL_FED], MAGE, { talents: [[105762, 5]] })),
  after(0, aura('APPLIED', mage, mage, 17628)),
  after(0, aura('APPLIED', mage, mage)),
  after(48, aura('REMOVED', mage, mage)),
  after(5, cast(mage, {}, { spell: '2136,"Fire Blast",4' })),
  after(30, debuff('APPLIED', mage, boss)),
  after(40, heal(mage, mage, { amount: 100, overhealing: 25 })),
];

describe('PlayerReport', () => {
  /** Lets every player have an invented specialization. */
  function knowOnly(spec: Spec) {
    vi.spyOn(KNOWN_SPECS, 'filter').mockReturnValue([spec]);
  }

  /** Reads a text as the visitor does, who also sees where a line ends. */
  function read(element: Element): string {
    const copy = element.cloneNode(true) as Element;
    copy.querySelectorAll('br').forEach((line) => {
      line.replaceWith(' ');
    });
    return copy.textContent.replace(/\s+/g, ' ').trim();
  }

  async function render(raid: FightRecord, guid = MAGE, address = '/') {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    await TestBed.inject(Router).navigateByUrl(address);
    const fixture = TestBed.createComponent(PlayerReport);
    fixture.componentRef.setInput('raid', raid);
    fixture.componentRef.setInput(
      'player',
      raid.fight.players.find((player) => player.guid === guid),
    );
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const texts = (parent: ParentNode, selector: string) =>
      [...parent.querySelectorAll(selector)].map(read);
    const sliders = () => [...page.querySelectorAll('input')];
    return {
      heading: texts(page, 'h3')[0],
      spec: texts(page, 'header p')[0],
      facts: [...page.querySelectorAll('dl > div')].map((fact) => texts(fact, 'dt, dd')),
      notes: texts(page, ':scope > .note'),
      /** The name of each section, with the title and the rating of what is in it. */
      sections: [...page.querySelectorAll('section')].map((section) => [
        ...texts(section, 'h4'),
        ...[...section.querySelectorAll('li')].map((row) =>
          [...texts(row, 'b'), ...texts(row, 'app-rating-sign')].join(': '),
        ),
      ]),
      sectionNotes: texts(page, 'section .note'),
      rows: texts(page, 'li .what'),
      icons: fixture.debugElement
        .queryAll(By.directive(SpellIcon))
        .map(({ componentInstance }) => (componentInstance as SpellIcon).spellId()),
      advice: texts(page, 'li p:not([aria-hidden])'),
      links: [...page.querySelectorAll('li a')].map((link) => [
        read(link),
        decodeURIComponent(link.getAttribute('href') ?? ''),
      ]),
      /** Whether each section has the times above its strips. */
      times: [...page.querySelectorAll('section')].map((section) =>
        Boolean(section.querySelector('.times')),
      ),
      strips: () => sliders().map((slider) => slider.getAttribute('aria-label')),
      colors: [...page.querySelectorAll<SVGElement>('app-time-strip svg')].map(
        ({ style }) => style.color,
      ),
      tabStops: () => sliders().filter(({ tabIndex }) => tabIndex === 0).length,
      focus: async (index: number) => {
        sliders()[index]?.focus();
        await fixture.whenStable();
      },
      press: async (key: string) => {
        document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key }));
        await fixture.whenStable();
        return document.activeElement?.getAttribute('aria-label');
      },
      /** What the strip tells that the visitor reads. */
      reading: () => texts(page, 'app-time-strip p'),
      pointers: () =>
        [...page.querySelectorAll<HTMLElement>('.pointer')].map(({ style }) => style.left),
    };
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('tells who the player is', async () => {
    knowOnly(SPEC);
    const report = await render(inventRaid(EVENTS));
    expect(report.heading).toBe('Ilvara Dawnwhisper');
    expect(report.spec).toBe('Frost Mage, Damage dealer');
    expect(report.facts).toEqual([
      ['Damage per second', '0'],
      ['Talent points', '5 Frost'],
    ]);
  });

  it('has each result in a section, and starts with what needs most work', async () => {
    knowOnly(SPEC);
    const report = await render(inventRaid(EVENTS));
    expect(report.sections).toEqual([
      [
        'What to improve',
        'Sunder Armor: Needs work',
        'Arcane Intellect: Could be better',
        'Potions: Could be better',
      ],
      ['What went well', 'Fire Blast', 'Staying alive', 'Flask', 'Food'],
      ['Good to know', 'Overhealing', 'Elixirs'],
    ]);
    expect(report.rows[0]).toBe(
      'Sunder Armor Uptime 50.0% of the time on an enemy Good: 90% or more Needs work',
    );
    expect(report.advice[0]).toBe('Renew it.');
    expect(report.times).toEqual([true, true, false]);
  });

  it('only has the color of a good result where the site rates it', async () => {
    knowOnly({ ...SPEC, checks: [CURSE, { ...BLAST, isInfo: true }] });
    const report = await render(inventRaid(EVENTS));
    expect(report.sections.at(-1)).toEqual(['Good to know', 'Fire Blast', 'Elixirs']);
    expect(report.colors).toEqual(['var(--gain)', 'var(--gain)', 'var(--text-muted)']);
  });

  it('shows the icon of each spell, also of one that nobody used', async () => {
    const combustion = { name: 'Combustion', ids: [11128, 11129] };
    knowOnly({ ...SPEC, checks: [{ ...BLAST, ability: combustion }, BLAST] });
    const report = await render(inventRaid(EVENTS));
    expect(report.sections[0]?.[1]).toBe('Combustion: Could be better');
    expect(report.icons[0]).toBe(11129);
    // Those of Fire Blast and of the flask.
    expect(report.icons).toEqual(expect.arrayContaining([2136, 17628]));
  });

  it('says so if there is nothing to improve', async () => {
    knowOnly({ ...SPEC, checks: [] });
    const potion = after(20, cast(mage, {}, { spell: '17531,"Restore Mana",1' }));
    const report = await render(inventRaid([...EVENTS, potion]));
    expect(report.sections[0]).toEqual(['What to improve']);
    expect(report.sectionNotes[0]).toBe('Nothing: every result with a goal is good.');
  });

  it('has the elixirs right after the flask, also if the flask is missing', async () => {
    knowOnly({ ...SPEC, checks: [] });
    const elixir = after(0, aura('APPLIED', mage, mage, 17538));
    const both = await render(inventRaid([...EVENTS, elixir]));
    const names = ['What went well', 'Staying alive', 'Flask', 'Elixirs', 'Food'];
    expect(both.sections[1]).toEqual(names);
    const alone = await render(inventRaid([...EVENTS.slice(0, 1), elixir]));
    expect(alone.sections[0]).toEqual([
      'What to improve',
      'Flask: Could be better',
      'Elixirs',
      'Potions: Could be better',
    ]);
  });

  it('also has the elixirs if the log cannot tell about a flask', async () => {
    const elixir = after(0, aura('APPLIED', unit(WARLOCK), unit(WARLOCK), 17538));
    const report = await render(inventRaid([...EVENTS, elixir]), WARLOCK);
    expect(report.sections.at(-1)).toEqual(['Good to know', 'Elixirs']);
  });

  it('warns about checks that no log has confirmed', async () => {
    knowOnly({ ...SPEC, isFromGuides: true });
    const report = await render(inventRaid(EVENTS));
    expect(report.notes[0]).toMatch(/^ForeverLogs knows Frost Mages only from guides so far\./);
  });

  it('only has the checks for everybody if the log does not have the talents', async () => {
    const report = await render(inventRaid(EVENTS), WARLOCK);
    expect(report.spec).toBe('Unknown class');
    expect(report.notes[0]).toMatch(/^The log does not have the talents of Morthan Duskweaver,/);
    expect(report.sections).toEqual([
      ['What to improve', 'Potions: Could be better'],
      ['What went well', 'Staying alive'],
    ]);
  });

  it('warns about a short try', async () => {
    const lines = [at(100, START), at(101, cast(mage)), at(140, KILL)];
    const report = await render(new FightRecord(readFight(...lines).fight));
    expect(report.notes).toContain(
      'This try was so short that a single mistake changes the results a lot.',
    );
    expect((await render(inventRaid(EVENTS))).notes.join()).not.toContain('short');
  });

  it('leads to the deaths and to the avoidable damage of the player in the whole try', async () => {
    const mechanics = [{ name: 'Ice Rain', hits: [901], avoidableBy: 'all' }] as const;
    vi.spyOn(KNOWN_BOSSES, 'get').mockReturnValue({ name: 'Frost Warden', mechanics });
    const rain = after(10, hit(boss, mage, {}, { spell: '901,"Ice Rain",16' }));
    // Another view showed a part of it before.
    const address = '/?target=5&from=20&to=40';
    const report = await render(inventRaid([rain, after(12, death(mage))]), MAGE, address);
    expect(report.links).toEqual([
      ['Show the deaths', `/?target=5&show=deaths&player=${MAGE}`],
      [
        'Show the avoidable damage',
        `/?target=5&show=damage-taken&ability=avoidable&by=ability&player=${MAGE}`,
      ],
    ]);
    // This player did nothing that a link could show.
    expect((await render(inventRaid([rain]), WARLOCK)).links).toEqual([]);
  });

  it('lets the visitor go through all the strips with the keyboard', async () => {
    knowOnly(SPEC);
    const report = await render(inventRaid(EVENTS));
    expect(report.strips()).toEqual([
      'Sunder Armor: missing 0:00 to 0:30',
      'Arcane Intellect: missing 0:48 to 1:00',
      'Fire Blast: ready, but not used 0:00 to 0:05',
      'Staying alive: alive 0:00 to 1:00',
    ]);
    expect(report.tabStops()).toBe(1);
    await report.focus(0);
    expect(report.reading()).toEqual(['0:00 to 0:30 missing']);
    await report.press('ArrowRight');
    expect(report.reading()).toEqual(['0:30 to 1:00 active']);
    expect(await report.press('ArrowDown')).toMatch(/^Arcane Intellect/);
    // From one section to the next one, at the same time of the fight.
    expect(await report.press('ArrowDown')).toMatch(/^Fire Blast/);
    expect(report.reading()).toEqual(['0:05 to 1:00 not ready again yet']);
    expect(report.pointers()).toEqual(['50%', '50%', '50%', '50%']);
    expect(await report.press('ArrowUp')).toMatch(/^Arcane Intellect/);
  });
});
