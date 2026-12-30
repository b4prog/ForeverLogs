import {
  afterRenderEffect,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  model,
  viewChild,
} from '@angular/core';
import type { Fight } from '../combat-log/fight';
import { shortenNames } from '../fight/name-player';
import { formatTime } from '../fight/time-range';
import { findJournal } from '../mechanics/find-journal';
import type { Occurrence } from '../mechanics/find-occurrences';
import type { PhaseSpan } from '../mechanics/find-phases';
import type { KnownBoss } from '../mechanics/mechanic';
import { summarizeWipe } from '../mechanics/summarize-wipe';
import { countUntil } from '../shared/count-until';
import { SpellIcon } from '../spell-icon/spell-icon';
import { describeLine } from './describe-line';
import { PanelHeading } from './panel-heading';
import type { ReplayClock } from './replay-clock';
import { ReplayLayout } from './replay-layout';
import { WipeText } from './wipe-text';

/** In milliseconds. A click on a time goes to this long before it, to show how it came to that. */
const LEAD = 3000;

/**
 * Tells what happened in a fight, and marks the line of what happened last in the replay. It keeps that line in
 * sight while the replay goes on, unless the visitor reads another part of the journal.
 */
@Component({
  selector: 'app-journal-list',
  imports: [PanelHeading, SpellIcon, WipeText],
  host: { '[class.minimized]': 'isMinimized()' },
  template: `
    <app-panel-heading name="Journal" [(isMinimized)]="isMinimized">
      @if (!isMinimized() && canFilter()) {
        <label>
          <input
            #deadly
            type="checkbox"
            [checked]="layout.hasOnlyDeaths()"
            (change)="layout.hasOnlyDeaths.set(deadly.checked)"
          />
          Only what cost a life
        </label>
      }
    </app-panel-heading>
    @if (!isMinimized()) {
      @if (wipe(); as summary) {
        <app-wipe-text [summary]="summary" [players]="players()" (clicked)="goTo($event)" />
      }
      @if (!boss()) {
        <p>ForeverLogs does not know what this boss does yet, so this only has the deaths.</p>
      } @else if (boss()?.isFromGuides) {
        <p>
          ForeverLogs knows this boss only from guides, so some of its mechanics can be missing.
        </p>
      }
      @if (lines().length === 0) {
        <p>{{ boss() ? 'There is nothing to tell about this try.' : 'Nobody died.' }}</p>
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
                  <b>{{ line.title }} </b>
                  @for (part of line.detail; track $index) {
                    <span [class.name]="part.color" [style.--class]="part.color">{{
                      part.text
                    }}</span>
                  }
                  @if (line.detail.length > 0 && line.cost.length > 0) {
                    <span>, </span>
                  }
                  @for (part of line.cost; track $index) {
                    <strong [class.name]="part.color" [style.--class]="part.color">{{
                      part.text
                    }}</strong>
                  }
                </span>
              </li>
            }
          </ol>
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      padding: 1rem;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
    }
    p,
    label,
    .box {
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
    /* Next to the drawing, the panel already has a height, and this uses what the texts above leave of it. */
    @media (min-width: 64rem) {
      .box {
        flex: 1 0 15rem;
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
    /* The colors of the classes are for marks. Only with a part of the text color, all of them can be read. */
    .name {
      color: color-mix(in srgb, var(--class), var(--text) 25%);
    }
  `,
})
export class JournalList {
  protected readonly layout = inject(ReplayLayout);
  /** Missing while the journal is minimized. */
  private readonly box = viewChild<ElementRef<HTMLElement>>('box');

  readonly fight = input.required<Fight>();
  /** Missing if the site does not know the boss. */
  readonly boss = input<KnownBoss>();
  readonly occurrences = input.required<readonly Occurrence[]>();
  readonly phases = input.required<readonly PhaseSpan[]>();
  readonly clock = input.required<ReplayClock>();

  /** Whether only the heading is left. */
  readonly isMinimized = model(false);

  protected readonly formatTime = formatTime;

  /** By GUID. */
  protected readonly players = computed(
    () => new Map(shortenNames(this.fight().players).map((player) => [player.guid, player])),
  );
  private readonly journal = computed(() =>
    findJournal(this.fight(), this.occurrences(), this.phases()),
  );
  /** Missing if this is no wipe, or if nobody died. */
  protected readonly wipe = computed(() => summarizeWipe(this.fight(), this.journal()));

  private readonly chapters = computed(() =>
    this.journal().map(({ phase, lines }, index) => {
      const id = `chapter-${index.toString()}`;
      return {
        id,
        phase,
        lines: lines.map((line, position) => ({
          id: `${id}-line-${position.toString()}`,
          time: line.time,
          ...describeLine(line, this.players()),
        })),
      };
    }),
  );
  protected readonly lines = computed(() => this.chapters().flatMap(({ lines }) => lines));

  /** Whether some of the lines cost a life, and others did not. */
  protected readonly canFilter = computed(
    () => new Set(this.lines().map(({ cost }) => cost.length === 0)).size > 1,
  );
  protected readonly shownChapters = computed(() => {
    if (!this.canFilter() || !this.layout.hasOnlyDeaths()) {
      return this.chapters();
    }
    return this.chapters()
      .map((chapter) => ({
        ...chapter,
        lines: chapter.lines.filter(({ cost }) => cost.length > 0),
      }))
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
    const box = this.box()?.nativeElement;
    if (box && !box.querySelector(':focus-visible')) {
      box.scrollTop += this.measureDistance();
    }
  }

  /**
   * How far the journal has to scroll until the current line is in the middle, or 0 if the visitor sees that line
   * already. At the edge, the next line would soon be out of sight. Before the first line, this is about the start of
   * the journal.
   */
  private measureDistance(): number {
    const box = this.box()?.nativeElement;
    const line = box?.querySelector('.current') ?? box?.querySelector('h4, li');
    if (!box || !line) {
      return 0;
    }
    const [seen, place] = [box.getBoundingClientRect(), line.getBoundingClientRect()];
    // The end of the journal can be below the window.
    const end = Math.min(seen.bottom, window.innerHeight);
    const [above, below] = [Math.trunc(place.top - seen.top), Math.trunc(place.bottom - end)];
    // The start of a line always stays in sight, even if the line is too long for the journal.
    return above >= 0 && below <= 0 ? 0 : Math.min(above, below + (end - seen.top) / 2);
  }
}
