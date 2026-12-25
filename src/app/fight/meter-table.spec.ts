import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { type MeterColumn, type MeterRow, MeterTable } from './meter-table';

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
      bars: () =>
        [...table.querySelectorAll<HTMLElement>('.bar')].map(({ style }) => [
          style.width,
          style.background,
        ]),
      link: table.querySelector<HTMLElement>('tbody a'),
      /** The column that gives the order, for a screen reader. */
      order: () =>
        [...table.querySelectorAll('[aria-sort]')].map(
          (title) => `${title.textContent.trim()} ${title.getAttribute('aria-sort') ?? ''}`,
        ),
      sortBy: async (title: string) => {
        const buttons = [...table.querySelectorAll('button')];
        buttons.find(({ textContent }) => textContent === title)?.click();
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
