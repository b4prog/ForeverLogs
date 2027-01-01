import { Component, computed, input, output } from '@angular/core';
import { SpellIcon } from '../spell-icon/spell-icon';
import { ReadingLabel } from './reading-label';
import { type TimeWindow, viewBoxOf } from './time-window';
import type { Track } from './track';

/** Shows a row of the timeline: its name, when something was there, and a number about it. */
@Component({
  selector: 'app-track-row',
  imports: [ReadingLabel, SpellIcon],
  host: { '[class.faded]': 'isFaded()' },
  template: `
    @let track = this.track();
    <span class="name" [title]="title()">
      @if (track.spellId !== undefined) {
        <app-spell-icon [spellId]="track.spellId" />
      }
      @if (canPress()) {
        <button
          type="button"
          [attr.aria-pressed]="isPressed()"
          [attr.aria-describedby]="describedBy()"
          (click)="pressed.emit()"
        >
          {{ track.name }}
        </button>
      } @else {
        <span class="text">{{ track.name }}</span>
      }
      @if (track.detail) {
        &ngsp;<small>{{ track.detail }}</small>
      }
    </span>
    <span class="strip" role="img" [attr.aria-label]="track.name + ': ' + track.summary">
      <svg [attr.viewBox]="viewBox()" preserveAspectRatio="none" aria-hidden="true">
        @for (shape of track.shapes; track $index) {
          <path [attr.class]="shape.kind" [attr.d]="shape.path" />
        }
      </svg>
      <app-reading-label
        [read]="track.read"
        [window]="window()"
        [time]="time()"
        [reach]="reach()"
      />
    </span>
    <span class="figure">{{ track.figure }}</span>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: var(--track-columns);
      gap: 0 0.625rem;
      align-items: center;
      min-height: 1.375rem;
      font-size: 0.8125rem;
    }
    :host(:hover) {
      background: var(--hover);
    }
    .name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    app-spell-icon {
      margin-right: 0.25rem;
    }
    button {
      padding: 0;
      border: none;
      border-radius: 0.25rem;
      background: none;
      text-decoration: underline;
      text-decoration-color: var(--border);
      text-underline-offset: 0.2em;
    }
    button:hover {
      background: none;
      text-decoration-color: currentcolor;
    }
    button:focus-visible {
      outline-offset: -2px;
    }
    button[aria-pressed='true'] {
      font-weight: 700;
      text-decoration-color: var(--accent);
      text-decoration-thickness: 2px;
    }
    small,
    .figure {
      color: var(--text-muted);
      font-size: 0.75rem;
      font-variant-numeric: tabular-nums;
    }
    .figure {
      text-align: right;
      white-space: nowrap;
    }
    .strip {
      position: relative;
      height: 1rem;
      border-bottom: 1px solid var(--border);
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    :host(.faded) svg {
      opacity: 0.35;
    }
    path {
      fill: none;
      stroke: currentColor;
      stroke-width: 2px;
      vector-effect: non-scaling-stroke;
    }
    /* All fills are strong enough for a contrast of 3. */
    .active {
      fill: color-mix(in srgb, var(--gain) 70%, transparent);
      stroke: none;
    }
    .risk {
      fill: color-mix(in srgb, var(--loss) 70%, transparent);
      stroke: none;
    }
    .edge {
      stroke: var(--text-muted);
      stroke-width: 1px;
    }
    .use,
    .moment {
      stroke: var(--gain);
      stroke-width: 4px;
    }
    /* A pin tells nothing about protection, so it has no color of its own. */
    .pinned {
      fill: color-mix(in srgb, var(--text-muted) 70%, transparent);
      stroke: none;
    }
    .moment {
      stroke: var(--text-muted);
    }
    .cast {
      fill: color-mix(in srgb, var(--text-muted) 70%, transparent);
      stroke: none;
    }
    .hit,
    .buster,
    .open {
      stroke: var(--loss);
    }
    .buster {
      stroke-width: 5px;
    }
    .avoided {
      stroke: var(--text-muted);
    }
    .covered,
    .own {
      stroke: var(--gain);
    }
    .unsure {
      stroke: var(--accent);
    }
    .other {
      stroke: var(--link);
    }
    /* Lies on top of the next row. */
    app-reading-label {
      top: 100%;
    }
    /* Without room for a column of names, each name is above its strip. */
    @media (max-width: 48rem) {
      :host {
        grid-template-columns: minmax(0, 1fr) auto;
        padding-block: 0.125rem;
      }
      /* On top of the lines of the deaths, which go through them here. */
      .name,
      .figure {
        position: relative;
        z-index: 2;
      }
      .strip {
        grid-row: 2;
        grid-column: 1 / -1;
      }
    }
  `,
})
export class TrackRow {
  readonly track = input.required<Track>();
  readonly window = input.required<TimeWindow>();
  /** Whether the name is a button, which does something with the row. */
  readonly canPress = input(false);
  readonly isPressed = input(false);
  /** Whether another row stands out. */
  readonly isFaded = input(false);
  /** The ID of a text that tells what the button does. */
  readonly describedBy = input<string>();
  /** The time that the pointer reads on this row, in milliseconds. Missing if it is somewhere else. */
  readonly time = input<number>();
  /** How far away from the pointer something can be, in milliseconds. */
  readonly reach = input(0);

  readonly pressed = output();

  protected readonly viewBox = computed(() => viewBoxOf(this.window()));
  protected readonly title = computed(() =>
    [this.track().name, this.track().detail].filter((text) => text).join(' '),
  );
}
