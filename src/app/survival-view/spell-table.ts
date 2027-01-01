import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { formatWhole } from '../fight/format-number';
import { SpellIcon } from '../spell-icon/spell-icon';
import { searchSpells, type SpellRow } from './list-spells';

/** How many rows the table has until the visitor wants more. */
const ROWS = 40;

const HINT =
  'These are the effects of this player and of the attackers that the site knows, and what you pinned. Their numbers are for the highest rank, without any bonus. A search also finds all other spells of this try.';

/** Lists the effects that the site knows, and finds any other spell of the fight. The visitor can pin all of them. */
@Component({
  selector: 'app-spell-table',
  imports: [SpellIcon],
  template: `
    <section class="glass" aria-labelledby="spells-title">
      <div class="top">
        <h3 id="spells-title">Effects and spells</h3>
        <label>
          Find a buff, a debuff or a spell
          <input
            #search
            type="search"
            placeholder="Name or ID"
            autocomplete="off"
            spellcheck="false"
            (input)="text.set(search.value)"
          />
        </label>
      </div>
      <p role="status">{{ note() }}</p>
      @if (found().length > 0) {
        <div class="scroll">
          <table aria-label="Effects and spells">
            <thead>
              <tr>
                <th scope="col"><span class="visually-hidden">Pin</span></th>
                <th scope="col">Name</th>
                <th scope="col">What it does</th>
                <th scope="col">From</th>
                <th scope="col">Active</th>
                <th scope="col">Evidence</th>
              </tr>
            </thead>
            <tbody>
              @for (spell of shown(); track spell.spellId) {
                <tr>
                  <td>
                    @let action = isPinned(spell) ? 'Unpin' : 'Pin';
                    <button
                      type="button"
                      [class.pinned]="isPinned(spell)"
                      [attr.aria-label]="action + ' ' + spell.name + ', ID ' + spell.spellId"
                      (click)="pinned.emit(spell.spellId)"
                    >
                      {{ action }}
                    </button>
                  </td>
                  <td>
                    <app-spell-icon [spellId]="spell.spellId" /> {{ spell.name }} &ngsp;<small
                      >ID {{ spell.spellId }}</small
                    >
                  </td>
                  <td>
                    {{ spell.text }} &ngsp;<small>{{ spell.family }}</small>
                  </td>
                  <td>{{ spell.providers }}</td>
                  <td>{{ spell.amount }}</td>
                  <td>{{ spell.evidence }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      @if (found().length > limit()) {
        <button type="button" (click)="showMore()">
          Show more of the {{ found().length - limit() }} others
        </button>
      }
    </section>
  `,
  styles: `
    section {
      padding: 1rem 1.25rem;
    }
    h3 {
      margin: 0;
    }
    label {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 0.75rem;
      align-items: center;
      font-size: 0.875rem;
    }
    input {
      box-sizing: border-box;
      width: 14rem;
      height: 2.25rem;
      padding: 0 0.75rem;
      border: 1px solid var(--text-muted);
      border-radius: 0.625rem;
      background: var(--field);
      color: var(--text);
      font: inherit;
      font-size: 1rem;
    }
    input::placeholder {
      color: var(--text-muted);
      opacity: 1;
    }
    p {
      margin: 0.25rem 0 0;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    .scroll {
      margin-block: 0.75rem;
      overflow-x: auto;
    }
    table {
      width: 100%;
      min-width: 48rem;
      border-collapse: collapse;
      font-size: 0.875rem;
      font-variant-numeric: tabular-nums;
    }
    th,
    td {
      padding: 0.3125rem 1rem 0.3125rem 0;
      text-align: left;
      vertical-align: top;
    }
    th {
      color: var(--text-muted);
      font-weight: inherit;
    }
    td:nth-child(5) {
      white-space: nowrap;
    }
    td:last-child {
      min-width: 8.5rem;
    }
    tbody tr {
      border-top: 1px solid var(--border);
    }
    tbody tr:hover {
      background: var(--hover);
    }
    small {
      color: var(--text-muted);
      font-size: 0.75rem;
      white-space: nowrap;
    }
    td button {
      padding: 0 0.5rem;
      font-size: 0.8125rem;
    }
    td .pinned {
      border-color: var(--accent);
      box-shadow: inset 0 0 0 1px var(--accent);
    }
  `,
})
export class SpellTable {
  readonly spells = input.required<readonly SpellRow[]>();
  /** The IDs of the spells that the timeline keeps in sight. */
  readonly pins = input.required<readonly number[]>();

  /** The visitor wants to keep a spell in sight, or no longer does. */
  readonly pinned = output<number>();

  protected readonly text = signal('');
  /** Also has what is no longer pinned. Otherwise its row would be gone with the focus, and with the way back. */
  private readonly kept = linkedSignal<readonly number[], readonly number[]>({
    source: this.pins,
    computation: (pins, previous) => [...new Set([...(previous?.value ?? []), ...pins])],
  });
  protected readonly found = computed(() => searchSpells(this.spells(), this.text(), this.kept()));
  protected readonly note = computed(() => {
    if (this.text().trim() === '') {
      return HINT;
    }
    const { length } = this.found();
    return length === 1 ? '1 spell found' : `${formatWhole(length)} spells found`;
  });
  protected readonly limit = linkedSignal({ source: this.found, computation: () => ROWS });
  protected readonly shown = computed(() => this.found().slice(0, this.limit()));

  protected isPinned({ spellId }: SpellRow): boolean {
    return this.pins().includes(spellId);
  }

  protected showMore(): void {
    this.limit.update((limit) => limit + ROWS);
  }
}
