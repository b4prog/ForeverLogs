import {
  Component,
  computed,
  type ElementRef,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { findTimes } from '../fight/chart-scale';
import { formatExactTime, formatTime } from '../fight/time-range';
import { findTankBusters } from '../mechanics/find-tank-busters';
import { UnitSign } from '../replay/unit-sign';
import { DragRange } from './drag-range';
import { listAbilities } from './list-abilities';
import { drawDamageChart, drawHealChart, drawHealthChart } from './list-charts';
import { drawCovers } from './list-covers';
import { drawPin, listEffects } from './list-effects';
import { listHeals } from './list-heals';
import { type NamePlace, placeNames } from './place-names';
import type { ChosenDeath, SurvivalChoices } from './survival-choices';
import { isInWindow, openWindow, placeIn, timeAt } from './time-window';
import { findNearest, type Track } from './track';
import { TrackChart } from './track-chart';
import { TrackRow } from './track-row';

/** More abilities of the enemies than this would push the protection of the player out of sight. */
const MAX_ABILITIES = 5;

/** In pixels. How far away from the pointer a hit can be. */
const REACH = 8;

/** Rows that belong together. */
interface Section {
  id: string;
  name: string;
  tracks: readonly Track[];
  /** What the visitor only sees on demand. */
  others: readonly Track[];
  /** Tells what these others are, such as `heals`. */
  note: string;
}

/** A death of the player, or a return to life. */
interface Mark extends NamePlace {
  /** In milliseconds. */
  time: number;
  /** From 0 to 100 percent of the width. */
  place: number;
  name: string;
  /** Missing for a return. */
  death?: ChosenDeath;
}

/**
 * Shows all that decided about the life of a player, on a single axis of time: the health, each hit, what was active
 * against it, and the heals. The pointer reads all of it at once, and a drag shows a part of the fight.
 */
@Component({
  selector: 'app-survival-timeline',
  imports: [TrackChart, TrackRow, UnitSign],
  template: `
    <div
      #board
      class="board"
      (selectstart)="stopSelection($event)"
      (pointerdown)="press($event)"
      (pointermove)="move($event)"
      (pointerup)="release($event)"
      (pointercancel)="drag.stop()"
      (pointerleave)="leave()"
    >
      <div class="axis">
        <div #plot class="plot" [style.--rows]="rows()">
          @for (time of times(); track $index) {
            <span class="time" [style.left.%]="place(1000 * time)">{{ formatTime(time) }}</span>
          }
          @for (mark of marks(); track mark.time) {
            @if (mark.death; as death) {
              <button
                type="button"
                class="mark"
                [class.before]="mark.isBefore"
                [class.lower]="mark.row > 0"
                [style.left.%]="mark.place"
                [style.--row]="mark.row"
                [attr.aria-pressed]="death.id === choices().death()?.id"
                [attr.aria-label]="mark.name + ' at ' + formatTime(mark.time / 1000)"
                (click)="choices().showDeath(death)"
              >
                <app-unit-sign [isDead]="true" color="var(--loss)" /> {{ mark.name }}
              </button>
            } @else {
              <span
                class="mark"
                [class.before]="mark.isBefore"
                [class.lower]="mark.row > 0"
                [style.left.%]="mark.place"
                [style.--row]="mark.row"
                >{{ mark.name }}</span
              >
            }
          }
          @if (pointer(); as pointer) {
            <span
              class="cursor-time"
              aria-hidden="true"
              [style.left.%]="pointer.place"
              [style.translate]="-pointer.place + '%'"
              >{{ formatExactTime(pointer.time) }}</span
            >
          }
        </div>
        <span class="scope">Whole fight</span>
      </div>
      @for (chart of charts(); track chart.name) {
        <app-track-chart
          [chart]="chart"
          [window]="window()"
          [time]="cursor()"
          [reach]="reach()"
          (pointerenter)="pointed.set(undefined)"
        />
      }
      <app-track-row
        [track]="covers()"
        [window]="window()"
        [time]="timeOn('covers')"
        [reach]="reach()"
        (pointerenter)="pointed.set('covers')"
      />
      @for (section of sections(); track section.id) {
        @if (section.id === 'heals') {
          <app-track-chart
            [chart]="healing()"
            [window]="window()"
            [time]="cursor()"
            [reach]="reach()"
            (pointerenter)="pointed.set(undefined)"
          />
        }
        <section [attr.aria-labelledby]="'section-' + section.id">
          <div class="title">
            <h4 [id]="'section-' + section.id">{{ section.name }}</h4>
            @if (section.others.length > 0) {
              <button
                type="button"
                [attr.aria-expanded]="isOpen(section.id)"
                (click)="toggle(section.id)"
              >
                {{ isOpen(section.id) ? 'Hide' : 'Show' }} {{ section.others.length }}
                {{ section.note }}
              </button>
            }
          </div>
          @for (track of rowsOf(section); track track.id) {
            @let ability = abilityOf(track);
            <app-track-row
              [track]="track"
              [window]="window()"
              [canPress]="ability !== undefined"
              [isPressed]="ability !== undefined && ability === marked()"
              [isFaded]="ability !== undefined && marked() !== undefined && ability !== marked()"
              describedBy="ability-hint"
              [time]="timeOn(track.id)"
              [reach]="reach()"
              (pressed)="ability && choices().mark(ability)"
              (pointerenter)="pointed.set(track.id)"
            />
          }
        </section>
      }
      @if (!hasProtection()) {
        <p>The log shows nothing that counts as protection of this player.</p>
      }
      <span id="ability-hint" hidden>Lets all attacks of this ability stand out</span>
      <div class="lines" aria-hidden="true">
        <div class="plot">
          @for (period of dead(); track period.from) {
            <span
              class="dead"
              [style.left.%]="place(period.from)"
              [style.right.%]="100 - place(period.to)"
            ></span>
          }
          @if (hit(); as hit) {
            <span class="hit" [style.left.%]="hit.place"></span>
          }
          @for (mark of marks(); track mark.time) {
            <span [class]="mark.death ? 'death' : 'return'" [style.left.%]="mark.place"></span>
          }
          @if (drag.drag(); as drag) {
            <span
              class="drag"
              [style.left.%]="place(drag.from)"
              [style.right.%]="100 - place(drag.to)"
            ></span>
          } @else if (pointer(); as pointer) {
            <span class="cursor" [style.left.%]="pointer.place"></span>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      --track-columns: 13rem minmax(0, 1fr) 3.5rem;
    }
    .board {
      position: relative;
      touch-action: pan-y;
    }
    .axis,
    .lines {
      display: grid;
      grid-template-columns: var(--track-columns);
      gap: 0 0.625rem;
    }
    .axis .plot,
    .lines .plot {
      position: relative;
      grid-column: 2;
    }
    /* The rows of the names, and below them the times. */
    .axis .plot {
      height: calc(1.25rem * var(--rows) + 1.25rem);
      border-bottom: 1px solid var(--border);
      font-size: 0.75rem;
      font-variant-numeric: tabular-nums;
    }
    /* The numbers at the end of the rows do not change with the part of the fight. */
    .scope {
      align-self: end;
      color: var(--text-muted);
      font-size: 0.6875rem;
      line-height: 1.2;
      text-align: right;
    }
    .time {
      position: absolute;
      bottom: 0.125rem;
      color: var(--text-muted);
      translate: -50%;
    }
    .mark {
      display: flex;
      position: absolute;
      z-index: 2;
      top: calc(1.25rem * var(--row));
      gap: 0.25rem;
      align-items: center;
      padding: 0 0.25rem;
      border: none;
      border-radius: 0.25rem;
      background: none;
      font-size: 0.75rem;
      font-weight: 700;
      white-space: nowrap;
    }
    .before {
      translate: -100%;
    }
    /* The lines of the names above go through these rows. */
    .lower {
      background: var(--surface);
    }
    button.mark:hover {
      background: var(--border);
    }
    .mark[aria-pressed='true'] {
      text-decoration: underline;
      text-decoration-thickness: 2px;
      text-underline-offset: 0.2em;
    }
    app-unit-sign {
      width: 0.5rem;
      height: 0.5rem;
    }
    .cursor-time {
      position: absolute;
      z-index: 3;
      bottom: 0.125rem;
      padding: 0 0.375rem;
      border: 1px solid var(--border);
      border-radius: 0.375rem;
      background: var(--surface);
      pointer-events: none;
    }
    .title {
      display: flex;
      flex-wrap: wrap;
      gap: 0 0.75rem;
      align-items: baseline;
      margin-top: 0.5rem;
    }
    h4 {
      margin: 0;
      font-size: 0.8125rem;
    }
    .title button {
      position: relative;
      z-index: 2;
      padding: 0;
      border: none;
      background: none;
      color: var(--link);
      font-size: 0.75rem;
      text-decoration: underline;
    }
    .title button:hover {
      background: none;
      text-decoration-thickness: 2px;
    }
    p {
      margin: 0.75rem 0 0;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    .lines {
      position: absolute;
      z-index: 1;
      inset: 1.25rem 0 0;
      overflow: hidden;
      pointer-events: none;
    }
    .lines span {
      position: absolute;
      inset-block: 0;
    }
    .dead {
      background: color-mix(in srgb, var(--text) 9%, transparent);
    }
    .death {
      border-left: 2px solid var(--loss);
      translate: -1px;
    }
    .return {
      border-left: 2px solid var(--gain);
      translate: -1px;
    }
    /* So wide that the line of a death at the same time does not hide it. */
    .hit {
      width: 0.625rem;
      background: color-mix(in srgb, var(--accent) 35%, transparent);
      translate: -50%;
    }
    .cursor {
      border-left: 1px solid var(--text);
    }
    .drag {
      border-inline: 1px solid var(--accent);
      background: color-mix(in srgb, var(--accent) 18%, transparent);
    }
    @media (max-width: 48rem) {
      .axis,
      .lines {
        grid-template-columns: minmax(0, 1fr);
      }
      .axis .plot,
      .lines .plot {
        grid-column: 1;
      }
      .scope {
        display: none;
      }
    }
  `,
})
export class SurvivalTimeline {
  private readonly board = viewChild.required<ElementRef<HTMLElement>>('board');
  private readonly plot = viewChild.required<ElementRef<HTMLElement>>('plot');

  readonly choices = input.required<SurvivalChoices>();

  protected readonly formatTime = formatTime;
  protected readonly formatExactTime = formatExactTime;
  protected readonly drag = new DragRange();

  protected readonly window = computed(() =>
    openWindow(this.choices().range(), this.choices().duration()),
  );
  protected readonly times = computed(() => {
    const { from, to } = this.choices().range();
    return findTimes(to, from);
  });
  private readonly survival = computed(() => this.choices().survival());
  private readonly players = computed(() => this.choices().players());
  protected readonly marked = computed(() => this.choices().marked()?.id);

  protected readonly dead = computed(() => {
    const { start, end } = this.window();
    return this.survival()
      .dead.filter(({ from, to }) => from < end && to > start)
      .map(({ from, to }) => ({ from: Math.max(from, start), to: Math.min(to, end) }));
  });
  protected readonly marks = computed<Mark[]>(() => {
    const deaths = this.choices().deaths();
    const marks = [
      ...deaths.map((death) => ({
        time: death.death.time,
        name: deaths.length > 1 ? `Death ${death.number.toString()}` : 'Death',
        death,
      })),
      ...this.survival()
        .lives.slice(1)
        .map(({ from: { time } }) => ({ time, name: 'Alive again', death: undefined })),
    ]
      .filter(({ time }) => isInWindow(this.window(), time))
      .map((mark) => ({ ...mark, place: this.place(mark.time) }));
    const names = placeNames(marks.map(({ place, death }) => ({ place, isDeath: !!death })));
    return marks.map((mark, index) => ({ ...mark, isBefore: false, row: 0, ...names[index] }));
  });
  /** How many rows the names of the marks need. There is always room for one, so that a zoom does not move the rest. */
  protected readonly rows = computed(() => Math.max(1, ...this.marks().map(({ row }) => row + 1)));
  /** The attack that the visitor looks at. Missing if it is outside of what the timeline shows. */
  protected readonly hit = computed(() => {
    const time = this.choices().hit()?.impact.time;
    return time !== undefined && isInWindow(this.window(), time)
      ? { place: this.place(time) }
      : undefined;
  });

  private readonly health = computed(() => {
    const unit = this.choices().healthUnit();
    return unit === 'hidden'
      ? []
      : [
          drawHealthChart(this.survival(), {
            isPercent: unit === 'percent',
            hasShields: this.choices().hasShields(),
          }),
        ];
  });
  private readonly damage = computed(() => {
    const stops = new Set(this.choices().stops());
    return drawDamageChart(this.choices().covers(), {
      window: this.choices().window(),
      duration: this.choices().duration(),
      isMarked: (cover) => stops.has(cover),
      players: this.players(),
    });
  });
  protected readonly charts = computed(() => [...this.health(), this.damage()]);
  protected readonly healing = computed(() =>
    drawHealChart(this.survival().recoveries, this.players()),
  );
  protected readonly covers = computed(() => drawCovers(this.choices().covers()));

  private readonly abilities = computed(() =>
    listAbilities(this.choices().covers(), {
      casts: this.choices().record().record.casts,
      players: this.players(),
      tankBusters: findTankBusters(this.choices().record().boss),
    }),
  );
  /** The abilities of the rows, by the ID of the row. */
  private readonly abilityIds = computed(
    () => new Map(this.abilities().map(({ id, ability }) => [id, ability])),
  );
  private readonly pins = computed(() =>
    this.choices()
      .pins()
      .map((id) => drawPin(id, this.survival(), this.choices().record(), this.players())),
  );
  private readonly effects = computed(() => listEffects(this.survival(), this.players()));
  private readonly heals = computed(() => listHeals(this.survival().recoveries, this.players()));
  protected readonly hasProtection = computed(() =>
    this.effects().groups.some(({ id }) => id !== 'risk'),
  );
  protected readonly sections = computed<Section[]>(() =>
    [
      {
        ...{ id: 'pins', name: 'Pinned, no proof of protection' },
        ...{ tracks: this.pins(), others: [], note: '' },
      },
      {
        ...{ id: 'abilities', name: 'Enemy abilities' },
        tracks: this.abilities().slice(0, MAX_ABILITIES),
        others: this.abilities().slice(MAX_ABILITIES),
        note: 'more',
      },
      ...this.effects().groups.map((group) => ({ ...group, others: [], note: '' })),
      {
        ...{ id: 'lasting', name: 'Lasting effects' },
        ...{ tracks: [], others: this.effects().lasting, note: 'not counted as protection' },
      },
      {
        ...{ id: 'heals', name: 'Heals by spell and healer' },
        ...{ tracks: [], others: this.heals(), note: '' },
      },
    ].filter(({ tracks, others }) => tracks.length + others.length > 0),
  );

  /** The sections that show all of their rows. It starts anew with another player. */
  private readonly open = linkedSignal<string, ReadonlySet<string>>({
    source: () => this.survival().guid,
    computation: () => new Set(),
  });

  /** The time under the pointer, in milliseconds. */
  protected readonly cursor = signal<number | undefined>(undefined);
  protected readonly pointer = computed(() => {
    const time = this.cursor();
    return time === undefined ? undefined : { time, place: this.place(time) };
  });
  /** In milliseconds. */
  protected readonly reach = signal(0);
  /** The ID of the row under the pointer. */
  protected readonly pointed = signal<string | undefined>(undefined);

  protected place(time: number): number {
    return placeIn(this.window(), time);
  }

  protected isOpen(section: string): boolean {
    return this.open().has(section);
  }

  protected toggle(section: string): void {
    this.open.update((open) => {
      const next = new Set(open);
      if (!next.delete(section)) {
        next.add(section);
      }
      return next;
    });
  }

  protected rowsOf({ id, tracks, others }: Section): readonly Track[] {
    return this.isOpen(id) ? [...tracks, ...others] : tracks;
  }

  /** Missing for a row that is no ability of an enemy. */
  protected abilityOf({ id }: Track): string | undefined {
    return this.abilityIds().get(id);
  }

  /** The time that the pointer reads on a row. Missing if it is on another one. */
  protected timeOn(row: string): number | undefined {
    return this.pointed() === row ? this.cursor() : undefined;
  }

  protected press(event: PointerEvent): void {
    const time = this.findTime(event);
    const isButton = event.target instanceof Element && event.target.closest('button');
    if (time !== undefined && !isButton) {
      this.cursor.set(time);
      this.drag.press(event, time, this.board().nativeElement);
    }
  }

  protected move(event: PointerEvent): void {
    this.cursor.set(this.findTime(event));
    this.drag.move(event, this.findNearTime(event));
  }

  protected leave(): void {
    this.cursor.set(undefined);
    this.pointed.set(undefined);
  }

  /** Shows what the pointer went over, or opens the hit under a pointer that only clicked. */
  protected release(event: PointerEvent): void {
    const range = this.drag.release(this.choices().duration());
    const time = this.findTime(event);
    if (range) {
      this.choices().range.set(range);
    } else if (time !== undefined && !(event.target as Element).closest('button')) {
      this.openHit(time);
    }
  }

  /** In Safari, a drag would select the text around the timeline. */
  protected stopSelection(event: Event): void {
    if (this.cursor() !== undefined) {
      event.preventDefault();
    }
  }

  /** On the row of an ability, this only opens the hits of that one. */
  private openHit(time: number): void {
    const ability = this.abilityIds().get(this.pointed() ?? '');
    const marks = this.choices()
      .findCovers(ability)
      .map((cover) => ({ time: cover.impact.time, cover }));
    const mark = findNearest(marks, time, this.reach());
    if (mark) {
      this.choices().openHit(mark.cover);
    }
  }

  /** The time at a pointer. Missing if it is next to the plot, such as on a name. */
  private findTime(event: PointerEvent): number | undefined {
    const { left, right } = this.plot().nativeElement.getBoundingClientRect();
    const isInside = left <= event.clientX && event.clientX <= right;
    return isInside ? this.findNearTime(event) : undefined;
  }

  /** The time at a pointer, or the nearest one that the timeline shows. */
  private findNearTime({ clientX }: PointerEvent): number {
    const { left, width } = this.plot().nativeElement.getBoundingClientRect();
    const { start, end } = this.window();
    this.reach.set((REACH * (end - start)) / Math.max(1, width));
    return timeAt(this.window(), (clientX - left) / Math.max(1, width));
  }
}
