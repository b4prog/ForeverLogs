import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { type MeterColumn, type MeterRow, MeterTable } from './meter-table';
import { CountTimeline } from './timeline';

describe('MeterTable', () => {
  interface Row extends MeterRow {
    amount: number;
    hits: number;
  }

  const columns: MeterColumn<Row>[] = [
    { label: 'Damage', value: ({ amount }) => amount, format: (value) => value.toString() },
    { label: 'Hits', value: ({ hits }) => hits, format: (value) => `${value.toString()} hits` },
  ];
  const mage = {
    id: 'a',
    name: 'Ilvara',
    detail: 'Mage',
    color: 'var(--mage)',
    link: { player: 'a' },
    amount: 50,
    hits: 9,
  };
  const warlock = { id: 'b', name: 'Morthan', amount: 200, hits: 7 };
  const druid = { id: 'c', name: 'Élune', amount: 120, hits: 8 };
  const total = { id: '', name: 'Total', amount: 370, hits: 24 };

  async function render() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent<MeterTable<Row>>(MeterTable);
    const setInputs = async (inputs: Record<string, unknown>) => {
      Object.entries(inputs).forEach(([name, value]) => {
        fixture.componentRef.setInput(name, value);
      });
      await fixture.whenStable();
    };
    const label = 'Damage by player';
    await setInputs({ label, nameLabel: 'Player', columns, rows: [mage, warlock, druid], total });
    const table = fixture.nativeElement as HTMLElement;
    const texts = (parent: ParentNode, selector: string) =>
      [...parent.querySelectorAll(selector)].map((element) =>
        element.textContent.replace(/\s+/g, ' ').trim(),
      );
    return {
      setInputs,
      region: table.querySelector('[role=region]'),
      rows: () => [...table.querySelectorAll('tr')].map((row) => texts(row, 'th, td')),
      names: () => texts(table, 'tbody th'),
      /** The names that have an icon. */
      icons: () => texts(table, '.name:has(app-spell-icon)'),
      classIcons: () => texts(table, '.name:has(app-class-icon)'),
      bars: () =>
        [...table.querySelectorAll<HTMLElement>('.bar')].map(({ style }) => [
          style.width,
          style.background,
        ]),
      timelines: () =>
        [...table.querySelectorAll('.timeline')].map((row) => [
          row.querySelector('input')?.getAttribute('aria-label'),
          row.querySelector('td')?.colSpan,
        ]),
      /** What each timeline reads at the time that the visitor looks at. */
      readings: () => texts(table, '.timeline'),
      pointers: () =>
        [...table.querySelectorAll<HTMLElement>('.pointer')].map(({ style }) => style.left),
      /** Sends an event of a mouse that is at a second of a timeline, which has 100 of them. */
      point: async (row: number, type: string, second: number) => {
        const strip = table.querySelectorAll('.strip')[row];
        if (strip) {
          // jsdom does not have a layout.
          strip.getBoundingClientRect = () => new DOMRect(0, 0, 100, 10);
          strip.dispatchEvent(new PointerEvent(type, { clientX: second, bubbles: true }));
        }
        await fixture.whenStable();
      },
      sliders: () => [...table.querySelectorAll('input')],
      /** Gives the focus to a timeline, or takes it away without one. */
      focus: async (slider?: HTMLElement) => {
        if (slider) {
          slider.focus();
        } else {
          (document.activeElement as HTMLElement | null)?.blur();
        }
        await fixture.whenStable();
      },
      press: async (...keys: string[]) => {
        for (const key of keys) {
          document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key }));
          await fixture.whenStable();
        }
      },
      link: table.querySelector<HTMLElement>('tbody a'),
      /** The column that gives the order, for a screen reader. */
      order: () =>
        [...table.querySelectorAll('[aria-sort]')].map(
          (title) => `${title.textContent.trim()} ${title.getAttribute('aria-sort') ?? ''}`,
        ),
      sortBy: async (title: string) => {
        const buttons = [...table.querySelectorAll('button')];
        buttons.find(({ textContent }) => textContent.trim() === title)?.click();
        await fixture.whenStable();
      },
    };
  }

  it('shows the highest value first, and the total at the end', async () => {
    const { rows, order } = await render();
    expect(rows()).toEqual([
      ['Player', 'Damage', 'Hits'],
      ['Morthan', '200', '7 hits'],
      ['Élune', '120', '8 hits'],
      ['Ilvara Mage', '50', '9 hits'],
      ['Total', '370', '24 hits'],
    ]);
    expect(order()).toEqual(['Damage descending']);
  });

  it('compares the rows with bars', async () => {
    const { bars } = await render();
    expect(bars()).toEqual([
      ['100%', ''],
      ['60%', ''],
      ['25%', 'var(--mage)'],
    ]);
  });

  it('has an icon before the name of an ability, and none before other names', async () => {
    const { setInputs, icons } = await render();
    expect(icons()).toEqual([]);
    await setInputs({ rows: [{ ...druid, spellId: 10157 }, warlock] });
    expect(icons()).toEqual(['Élune']);
  });

  it('has an icon before the name of a player whose class it knows', async () => {
    const { setInputs, classIcons } = await render();
    expect(classIcons()).toEqual([]);
    await setInputs({ rows: [{ ...mage, playerClass: 'Mage' }, warlock] });
    expect(classIcons()).toEqual(['Ilvara Mage']);
  });

  it('has no last row if the rows do not add up to anything', async () => {
    const { setInputs, rows } = await render();
    await setInputs({ total: undefined });
    expect(rows().at(-1)).toEqual(['Ilvara Mage', '50', '9 hits']);
  });

  describe('with timelines', () => {
    /** Something that was there from one second to another. */
    function timeline(from: number, to: number): CountTimeline {
      const steps = [0, from, to, 100].map((second) => second * 1000);
      const periods = [0, 1, 0].map((count, index) => ({
        from: steps[index] ?? 0,
        to: steps[index + 1] ?? 0,
        count,
      }));
      return new CountTimeline({ unit: 'active', periods }, 100_000);
    }

    async function renderTimelines() {
      const table = await render();
      const rows = [
        { ...mage, timeline: timeline(10, 40) },
        { ...druid, timeline: timeline(30, 80) },
      ];
      await table.setInputs({ rows, total: undefined });
      return table;
    }

    it('has them under their rows, instead of the bars', async () => {
      const { names, timelines, bars } = await renderTimelines();
      expect(names()).toEqual(['Élune', 'Ilvara Mage']);
      expect(timelines()).toEqual([
        ['Élune: 0:30 to 1:20', 3],
        ['Ilvara: 0:10 to 0:40', 3],
      ]);
      expect(bars()).toEqual([]);
    });

    it('marks the time under the pointer on all of them, and reads the one that it is on', async () => {
      const { point, pointers, readings } = await renderTimelines();
      await point(1, 'pointermove', 20);
      expect(pointers()).toEqual(['20%', '20%']);
      expect(readings()).toEqual(['', '1 active from 0:10 to 0:40']);
      await point(1, 'pointerleave', 20);
      expect(pointers()).toEqual([]);
      expect(readings()).toEqual(['', '']);
    });

    it('goes to the other rows at the same time of the fight with the arrow keys', async () => {
      const { sliders, focus, press, readings, pointers } = await renderTimelines();
      await focus(sliders()[0]);
      expect(readings()).toEqual(['0 active from 0:00 to 0:30', '']);
      await press('ArrowRight', 'ArrowDown');
      expect(document.activeElement).toBe(sliders()[1]);
      expect(readings()).toEqual(['', '1 active from 0:10 to 0:40']);
      expect(pointers()).toEqual(['30%', '30%']);
      // There is no other row below.
      await press('ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowUp');
      expect(document.activeElement).toBe(sliders()[0]);
      expect(readings()).toEqual(['1 active from 0:30 to 1:20', '']);
      expect(pointers()).toEqual(['40%', '40%']);
      await focus();
      expect(readings()).toEqual(['', '']);
      expect(pointers()).toEqual([]);
    });

    it('is a single stop for the Tab key, where the visitor last was', async () => {
      const { sliders, focus, press, setInputs, sortBy } = await renderTimelines();
      const stops = () => sliders().map(({ tabIndex }) => tabIndex);
      expect(stops()).toEqual([0, -1]);
      await focus(sliders()[0]);
      await press('ArrowDown');
      await focus();
      expect(stops()).toEqual([-1, 0]);
      await sortBy('Hits');
      expect(stops()).toEqual([0, -1]);
      await sortBy('Hits');
      expect(stops()).toEqual([-1, 0]);
      await setInputs({ rows: [{ ...druid, timeline: timeline(30, 80) }] });
      expect(stops()).toEqual([0]);
    });

    it('reads what the visitor used last, the pointer or the keyboard', async () => {
      const { sliders, focus, press, point, readings } = await renderTimelines();
      await focus(sliders()[0]);
      await press('ArrowRight');
      await point(1, 'pointermove', 5);
      expect(readings()).toEqual(['', '0 active from 0:00 to 0:10']);
      await point(1, 'pointerleave', 5);
      expect(readings()).toEqual(['1 active from 0:30 to 1:20', '']);
      await point(1, 'pointermove', 5);
      await press('ArrowRight');
      expect(readings()).toEqual(['0 active from 1:20 to 1:40', '']);
    });
  });

  it('sorts by the column that the visitor chooses, then the other way around', async () => {
    const { sortBy, names, order } = await render();
    await sortBy('Hits');
    expect(names()).toEqual(['Ilvara Mage', 'Élune', 'Morthan']);
    await sortBy('Hits');
    expect(names()).toEqual(['Morthan', 'Élune', 'Ilvara Mage']);
    expect(order()).toEqual(['Hits ascending']);
    await sortBy('Player');
    expect(names()).toEqual(['Élune', 'Ilvara Mage', 'Morthan']);
    expect(order()).toEqual(['Player ascending']);
  });

  it('keeps the order that the visitor chose until there are other columns', async () => {
    const { sortBy, order, setInputs } = await render();
    await sortBy('Hits');
    await setInputs({ columns: [...columns] });
    expect(order()).toEqual(['Hits descending']);
    await setInputs({
      columns: columns.map((column) => ({ ...column, label: `${column.label}!` })),
    });
    expect(order()).toEqual(['Damage! descending']);
  });

  it('keeps the focus when the link that has it goes away', async () => {
    const { link, region, setInputs } = await render();
    expect(link?.getAttribute('href')).toBe('/?player=a');
    link?.focus();
    await setInputs({ label: 'Damage by ability', rows: [druid] });
    expect(document.activeElement).toBe(region);
  });

  it('leaves the focus where it is when it is not in the table', async () => {
    const { setInputs } = await render();
    expect(document.activeElement).toBe(document.body);
    const button = document.body.appendChild(document.createElement('button'));
    button.focus();
    await setInputs({ label: 'Damage by ability', rows: [druid] });
    expect(document.activeElement).toBe(button);
    button.remove();
  });
});
