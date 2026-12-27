import {
  afterRenderEffect,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import type { Fight } from '../combat-log/fight';
import { shortenNames } from '../fight/name-player';
import { formatTime } from '../fight/time-range';
import { findJournal } from '../mechanics/find-journal';
import type { Occurrence } from '../mechanics/find-occurrences';
import type { PhaseSpan } from '../mechanics/find-phases';
import { countUntil } from '../shared/count-until';
import { SpellIcon } from '../spell-icon/spell-icon';
import { describeLine } from './describe-line';
import type { ReplayClock } from './replay-clock';
import { ReplayLayout } from './replay-layout';

/** In milliseconds. A click on a time goes to this long before it, to show how it came to that. */
const LEAD = 3000;

/**
 * Tells what happened in a fight, and marks the line of what happened last in the replay. It keeps that line in
 * sight while the replay goes on, unless the visitor reads another part of the journal.
 */
@Component({
  selector: 'app-journal-list',
  imports: [SpellIcon],
  template: `
    @if (!occurrences()) {
      <p>ForeverLogs does not know what this boss does yet, so this only has the deaths.</p>
    }
    @if (canFilter()) {
      <label>
        <input
          #deadly
          type="checkbox"
          [checked]="layout.hasOnlyDeaths()"
          (change)="layout.hasOnlyDeaths.set(deadly.checked)"
        />
        Only what cost a life
      </label>
    } @else if (lines().length === 0) {
      <p>{{ occurrences() ? 'There is nothing to tell about this try.' : 'Nobody died.' }}</p>
    }
    <div #box class="box" (scroll)="isFollowing = isInSight()">
      @for (chapter of shownChapters(); track chapter.id) {
        @if (chapter.phase; as phase) {
          <h4>
            <button type="button" [attr.aria-describedby]="chapter.id" (click)="goTo(phase.from)">
              {{ formatTime(phase.from / 1000) }}
            </button>
            <span [id]="chapter.id">{{ phase.name }}</span>
          </h4>
        }
        <ol>
          @for (line of chapter.lines; track line.id) {
            <li [class.current]="line === current()">
              <button
                type="button"
                [attr.aria-current]="line === current() || null"
                [attr.aria-describedby]="line.id"
                (click)="goTo(line.time)"
              >
                {{ formatTime(line.time / 1000) }}
              </button>
              <app-spell-icon [spellId]="line.spellId" />
              <span [id]="line.id">
                <b>{{ line.title }}</b> {{ line.detail }}{{ line.detail && line.cost && ',' }}
                @if (line.cost) {
                  <strong>{{ line.cost }}</strong>
                }
              </span>
            </li>
          }
        </ol>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 0.5rem;
      min-height: 0;
      font-size: 0.875rem;
      line-height: 1.375;
    }
    p {
      margin: 0;
      color: var(--text-muted);
    }
    label {
      display: flex;
      gap: 0.375rem;
      align-items: center;
    }
    input {
      width: 1rem;
      height: 1rem;
      margin: 0;
      accent-color: var(--link);
    }
    /* Only this scrolls while the replay plays, and never the page. */
    .box {
      max-height: max(20rem, 60vh);
      margin-inline: -0.5rem;
      overflow-y: auto;
      overflow-wrap: anywhere;
    }
    /* The panel is as high as the drawing next to it, and the journal uses all of that. */
    @media (min-width: 64rem) {
      .box {
        max-height: none;
      }
    }
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    h4,
    li {
      display: grid;
      position: relative;
      grid-template-columns: 2.5rem minmax(0, 1fr);
      gap: 0.5rem;
      align-items: start;
      padding: 0.25rem 0.5rem;
    }
    li {
      grid-template-columns: 2.5rem auto minmax(0, 1fr);
    }
    h4 {
      margin: 0;
      color: var(--text-muted);
      font-size: inherit;
    }
    ol + h4 {
      margin-top: 0.5rem;
    }
    li:hover,
    h4:hover,
    .current {
      background: var(--page);
    }
    /* A border, because the high contrast mode of Windows would remove a background. */
    .current::before {
      position: absolute;
      inset-block: 0;
      left: 0;
      border-left: 0.25rem solid var(--accent);
      content: '';
    }
    button {
      padding: 0;
      border: none;
      background: none;
      color: var(--link);
      font-variant-numeric: tabular-nums;
      text-align: left;
      text-decoration: underline;
    }
    /* Covers the line, so that a click anywhere on it goes to its time. */
    button::after {
      position: absolute;
      inset: 0;
      content: '';
    }
    app-spell-icon {
      font-size: 1rem;
    }
    strong {
      color: var(--loss);
    }
  `,
})
export class JournalList {
  protected readonly layout = inject(ReplayLayout);
  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');

  readonly fight = input.required<Fight>();
  /** Missing if the site does not know the boss. */
  readonly occurrences = input<readonly Occurrence[]>();
  readonly phases = input.required<readonly PhaseSpan[]>();
  readonly clock = input.required<ReplayClock>();

  protected readonly formatTime = formatTime;

  private readonly chapters = computed(() => {
    const players = new Map(shortenNames(this.fight().players).map((one) => [one.guid, one]));
    const chapters = findJournal(this.fight(), this.occurrences() ?? [], this.phases());
    return chapters.map(({ phase, lines }, index) => {
      const id = `chapter-${index.toString()}`;
      return {
        id,
        phase,
        lines: lines.map((line, position) => ({
          id: `${id}-line-${position.toString()}`,
          time: line.time,
          ...describeLine(line, players),
        })),
      };
    });
  });
  protected readonly lines = computed(() => this.chapters().flatMap(({ lines }) => lines));

  /** Whether some of the lines cost a life, and others did not. */
  protected readonly canFilter = computed(
    () => new Set(this.lines().map(({ cost }) => cost === '')).size > 1,
  );
  protected readonly shownChapters = computed(() => {
    if (!this.canFilter() || !this.layout.hasOnlyDeaths()) {
      return this.chapters();
    }
    return this.chapters()
      .map((chapter) => ({ ...chapter, lines: chapter.lines.filter(({ cost }) => cost !== '') }))
      .filter(({ lines }) => lines.length > 0);
  });
  private readonly shownLines = computed(() => this.shownChapters().flatMap(({ lines }) => lines));

  /** The line of what happened last. Missing before the first one. */
  protected readonly current = computed(() => {
    const lines = this.shownLines();
    return lines[countUntil(lines, this.clock().time(), ({ time }) => time) - 1];
  });

  /** Whether the journal keeps the current line in sight while the replay goes on. */
  protected isFollowing = true;

  constructor() {
    // Whoever goes to another time, plays the replay or filters the lines wants to see the current one.
    afterRenderEffect(() => {
      this.clock().jumps();
      this.shownChapters();
      this.isFollowing = true;
      this.showCurrent();
    });
    // It only goes on by itself until they scroll it, and again as soon as they see the current line.
    afterRenderEffect(() => {
      this.current();
      this.isFollowing ||= this.isInSight();
      if (this.isFollowing) {
        this.showCurrent();
      }
    });
  }

  protected goTo(time: number): void {
    this.clock().goTo(time - LEAD);
  }

  protected isInSight(): boolean {
    return this.measureDistance() === 0;
  }

  /** Does nothing for somebody who goes through the journal with the keyboard, because they would lose their place. */
  private showCurrent(): void {
    const box = this.box().nativeElement;
    const distance = this.measureDistance();
    if (distance !== 0 && !box.querySelector(':focus-visible')) {
      // A line below goes to the middle, or else the next one would already be out of sight again.
      box.scrollTop += distance > 0 ? distance + box.clientHeight / 2 : distance;
    }
  }

  /**
   * How far the current line is below the part of the journal that the visitor sees, in whole pixels, or above it if
   * this is negative. Before the first line, it is the same for the start of the journal.
   */
  private measureDistance(): number {
    const box = this.box().nativeElement;
    const line = box.querySelector('.current') ?? box.querySelector('h4, li');
    if (!line) {
      return 0;
    }
    const [seen, place] = [box.getBoundingClientRect(), line.getBoundingClientRect()];
    const [above, below] = [place.top - seen.top, place.bottom - seen.bottom];
    return Math.trunc(Math.min(0, above) || Math.max(0, below));
  }
}
