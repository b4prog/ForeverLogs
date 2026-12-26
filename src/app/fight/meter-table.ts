import {
  afterRenderEffect,
  Component,
  computed,
  DOCUMENT,
  type ElementRef,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import { ClassIcon } from '../class-icon/class-icon';
import type { PlayerClass } from '../combat-log/fight';
import { SpellIcon } from '../spell-icon/spell-icon';
import type { TimeRange } from './time-range';
import { TimeStrip } from './time-strip';
import type { Timeline } from './timeline';

/** A row that a table can show, such as a player. */
export interface MeterRow {
  id: string;
  name: string;
  /** What else tells the row apart, such as the class of the player. */
  detail?: string;
  /** Gives the row its icon. Missing if the row is no player, or if the site does not know the class. */
  playerClass?: PlayerClass;
  /** The spell that gives the row its icon, or `NO_SPELL`. Missing if the row is no ability. */
  spellId?: number;
  /** The color of the bar or of the timeline, as CSS has it. */
  color?: string;
  /** What happened when. It takes the place of the bar. */
  timeline?: Timeline;
  /** What to change in the address of the page to see more of this row. */
  link?: Params;
}

export interface MeterColumn<Row> {
  label: string;
  value: (row: Row) => number;
  format: (value: number) => string;
}

/** A time on the timeline of a row, in seconds after the pull. */
interface Place {
  id: string;
  second: number;
}

/** The position of the names, which come before the other columns. */
const NAMES = -1;

/**
 * Compares rows, such as the players of the raid. The bars show the first column, which also gives the
 * order until the visitor chooses another one.
 */
@Component({
  selector: 'app-meter-table',
  imports: [ClassIcon, RouterLink, SpellIcon, TimeStrip],
  template: `
    <div #region role="region" tabindex="-1" [attr.aria-label]="label()">
      <table>
        <caption class="visually-hidden">
          {{
            label()
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col" [attr.aria-sort]="orderOf(names)">
              <button type="button" (click)="sortBy(names)">{{ nameLabel() }}</button>
            </th>
            @for (column of columns(); track column.label) {
              <th scope="col" [attr.aria-sort]="orderOf($index)">
                <button #title type="button" (focus)="show(title)" (click)="sortBy($index)">
                  {{ column.label }}
                </button>
              </th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of sortedRows(); track row.id) {
            <tr>
              <th scope="row">
                <span class="name">
                  @if (row.spellId !== undefined) {
                    <app-spell-icon [spellId]="row.spellId" />
                  }
                  @if (row.playerClass; as playerClass) {
                    <app-class-icon [playerClass]="playerClass" />
                  }
                  @if (row.link; as link) {
                    <a
                      [routerLink]="[]"
                      [queryParams]="link"
                      queryParamsHandling="merge"
                      scroll="manual"
                      >{{ row.name }}</a
                    >
                  } @else {
                    {{ row.name }}
                  }
                  @if (row.detail; as detail) {
                    &ngsp;<span class="detail">{{ detail }}</span>
                  }
                </span>
                @if (!row.timeline) {
                  <span class="bar" [style.width.%]="lengthOf(row)" [style.background]="row.color">
                  </span>
                }
              </th>
              @for (column of columns(); track column.label) {
                <td>{{ column.format(column.value(row)) }}</td>
              }
            </tr>
            @if (row.timeline; as timeline) {
              <tr class="timeline">
                <td [attr.colspan]="columns().length + 1">
                  <app-time-strip
                    #strip
                    [name]="row.name"
                    [timeline]="timeline"
                    [range]="range()"
                    [color]="row.color"
                    [second]="place()?.second"
                    [isRead]="place()?.id === row.id"
                    [isTabStop]="tabStop() === row.id"
                    (pointed)="point(row.id, $event)"
                    (focused)="focus(row.id, $event)"
                    (moved)="goOn(strip, $event)"
                  />
                </td>
              </tr>
            }
          }
        </tbody>
        @if (total(); as total) {
          <tfoot>
            <tr>
              <th scope="row">{{ total.name }}</th>
              @for (column of columns(); track column.label) {
                <td>{{ column.format(column.value(total)) }}</td>
              }
            </tr>
          </tfoot>
        }
      </table>
    </div>
  `,
  styles: `
    /* On a narrow screen, the table scrolls and not the page. */
    div {
      container-type: inline-size;
      overflow-x: auto;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    th,
    td {
      padding: 0.5rem 0.75rem;
      font-weight: inherit;
      text-align: right;
    }
    /* The names stay in sight while the other columns scroll. */
    th:first-child {
      position: sticky;
      left: 0;
      z-index: 1;
      width: 45%;
      padding-left: 1.25rem;
      background: var(--surface);
      text-align: left;
    }
    th:last-child,
    td:last-child {
      padding-right: 1.25rem;
    }
    /* Room for the arrow that marks the order, or the names would cover it. */
    thead th + th {
      padding-left: 1.25rem;
    }
    tbody tr {
      border-top: 1px solid var(--border);
    }
    tfoot tr {
      border-top: 2px solid var(--border);
      font-weight: 700;
    }
    /* A row with a timeline has two lines. The second one fills the screen and does not scroll. */
    tr:has(+ .timeline) > * {
      padding-bottom: 0.125rem;
    }
    tbody .timeline {
      border: none;
    }
    .timeline td {
      padding: 0 0 0.375rem;
      text-align: left;
    }
    .timeline:last-child td {
      padding-bottom: 1.125rem;
    }
    app-time-strip {
      position: sticky;
      left: 0;
      z-index: 2;
      box-sizing: border-box;
      width: 100cqw;
    }
    button {
      position: relative;
      padding: 0;
      border: none;
      border-radius: 0;
      background: none;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    button:hover {
      color: var(--text);
    }
    /* The names cover this part of the table, so a title that has the focus must not scroll to it. */
    th + th button {
      scroll-margin-inline: calc(60cqw + 1rem) 0.5rem;
    }
    [aria-sort] button {
      color: var(--text);
      font-weight: 600;
    }
    /* The arrow is between two columns, so that it does not move the titles. */
    button::after {
      position: absolute;
      right: calc(100% + 0.25em);
    }
    th:first-child button::after {
      right: auto;
      left: calc(100% + 0.25em);
    }
    /* The empty text after the slash is for screen readers, which already tell the order. */
    [aria-sort='ascending'] button::after {
      content: '↑';
      content: '↑' / '';
    }
    [aria-sort='descending'] button::after {
      content: '↓';
      content: '↓' / '';
    }
    /* Goes to the next line if it is long, so that the names leave room for the other columns. */
    .name {
      display: block;
      width: max-content;
      max-width: calc(60cqw - 1.25rem);
      overflow-wrap: anywhere;
      white-space: normal;
    }
    app-class-icon,
    app-spell-icon {
      margin-right: 0.5rem;
    }
    .detail {
      margin-left: 0.25rem;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    .bar {
      display: block;
      height: 0.25rem;
      margin-top: 0.25rem;
      border-radius: 0 0.25rem 0.25rem 0;
      background: var(--accent);
      /* The high contrast mode of Windows would remove the color, and the bar with it. */
      forced-color-adjust: none;
    }
    @media (max-width: 40rem) {
      th,
      td {
        padding-inline: 0.5rem;
      }
      th:first-child {
        padding-left: 0.75rem;
      }
      .detail {
        display: block;
        margin: 0;
      }
    }
  `,
})
export class MeterTable<Row extends MeterRow> {
  private readonly region = viewChild.required<ElementRef<HTMLElement>>('region');
  private readonly strips = viewChildren(TimeStrip);

  /** Tells what the table shows. */
  readonly label = input.required<string>();
  /** The title of the column that has the names. */
  readonly nameLabel = input.required<string>();
  readonly columns = input.required<readonly MeterColumn<Row>[]>();
  readonly rows = input.required<readonly Row[]>();
  /** Missing if the rows do not add up to anything. */
  readonly total = input<Row>();
  /** The part of the fight that the timelines do not dim. Missing for the whole fight. */
  readonly range = input<TimeRange>();

  protected readonly names = NAMES;
  /** The titles of the columns. Unlike the columns, they stay the same when only the values change. */
  private readonly titles = computed(() =>
    this.columns()
      .map(({ label }) => label)
      .join(),
  );
  private readonly order = linkedSignal({
    source: this.titles,
    computation: () => ({ column: 0, isDescending: true }),
  });
  private readonly pointed = signal<Place | undefined>(undefined);
  private readonly focused = signal<Place | undefined>(undefined);
  /** Where the visitor reads a timeline, with a pointer or with the keyboard. */
  protected readonly place = computed(() => this.pointed() ?? this.focused());
  private readonly lastFocused = signal<string | undefined>(undefined);
  /**
   * The row whose timeline the Tab key goes to: the last one that had the focus, or the first one. With a
   * stop for each of them, there would be twice as many on the way to a link.
   */
  protected readonly tabStop = computed(() => {
    const rows = this.sortedRows();
    return (rows.find(({ id }) => id === this.lastFocused()) ?? rows[0])?.id;
  });
  private readonly highest = computed(() =>
    Math.max(1, ...this.rows().map((row) => this.measure(row))),
  );

  protected readonly sortedRows = computed(() => {
    const { column, isDescending } = this.order();
    const value = this.columns()[column]?.value;
    const compare = value
      ? (row: Row, other: Row) => value(row) - value(other)
      : (row: Row, other: Row) => row.name.localeCompare(other.name);
    const direction = isDescending ? -1 : 1;
    return [...this.rows()].sort((row, other) => direction * compare(row, other));
  });

  constructor() {
    const document = inject(DOCUMENT);
    let isFirst = true;
    // When the table shows something else, the link that the visitor followed can go away with its row,
    // and the focus with it.
    afterRenderEffect(() => {
      this.label();
      if (!isFirst && document.activeElement === document.body) {
        this.region().nativeElement.focus({ preventScroll: true });
      }
      isFirst = false;
    });
  }

  protected orderOf(column: number): 'ascending' | 'descending' | null {
    const order = this.order();
    if (order.column !== column) {
      return null;
    }
    return order.isDescending ? 'descending' : 'ascending';
  }

  /** The highest values come first, but the names are in the order of the alphabet. */
  protected sortBy(column: number): void {
    this.order.update((order) => ({
      column,
      isDescending: order.column === column ? !order.isDescending : column !== NAMES,
    }));
  }

  /**
   * Scrolls to a title that has the focus. Browsers do that too, but not if a part of it is in sight or if
   * the names cover it. A pointer does not need it, and a title that moves away from it would miss the click.
   */
  protected show(title: HTMLElement): void {
    if (title.matches(':focus-visible')) {
      title.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  protected point(id: string, second?: number): void {
    this.pointed.set(second === undefined ? undefined : { id, second });
  }

  protected focus(id: string, second?: number): void {
    if (second === undefined) {
      this.focused.set(undefined);
      return;
    }
    this.focused.set({ id, second });
    this.lastFocused.set(id);
    // A finger or a mouse that does not move no longer matters.
    this.pointed.set(undefined);
  }

  /** Goes on to the timeline of another row, at the same time of the fight. */
  protected goOn(strip: TimeStrip, step: number): void {
    const strips = this.strips();
    strips[strips.indexOf(strip) + step]?.focus(this.focused()?.second ?? 0);
  }

  /** The length of the bar, in percent. */
  protected lengthOf(row: Row): number {
    return (100 * this.measure(row)) / this.highest();
  }

  private measure(row: Row): number {
    return this.columns()[0]?.value(row) ?? 0;
  }
}
