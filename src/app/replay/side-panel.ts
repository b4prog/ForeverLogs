import { Component, computed, inject, input, output } from '@angular/core';
import type { Fight } from '../combat-log/fight';
import type { Occurrence } from '../mechanics/find-occurrences';
import type { PhaseSpan } from '../mechanics/find-phases';
import { RadioGroup, type RadioOption } from '../shared/radio-group';
import { JournalList } from './journal-list';
import { RaidList } from './raid-list';
import type { ReplayUnit } from './replay';
import type { ReplayClock } from './replay-clock';
import { type PanelView, ReplayLayout } from './replay-layout';

const VIEWS: readonly RadioOption<PanelView>[] = [
  { value: 'raid', name: 'Raid' },
  { value: 'journal', name: 'Journal' },
];

/** The panel next to the drawing of a replay. It has the raid or the journal, and the visitor can minimize it. */
@Component({
  selector: 'app-side-panel',
  imports: [JournalList, RadioGroup, RaidList],
  host: { '[class.minimized]': 'isMinimized()' },
  template: `
    <header>
      <h3 [class.visually-hidden]="!isMinimized()">{{ title() }}</h3>
      @if (!isMinimized()) {
        <app-radio-group label="View" [options]="views" [(chosen)]="layout.panelView" />
      }
      <p>{{ summary() }}</p>
      <button type="button" (click)="isMinimized.set(!isMinimized())">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2 3H14V13H2ZM10 3V13" />
          @if (!isMinimized()) {
            <path class="filled" d="M10 3H14V13H10Z" />
          }
        </svg>
        <span class="visually-hidden">
          {{ isMinimized() ? 'Show' : 'Minimize' }} the {{ title().toLowerCase() }}
        </span>
      </button>
    </header>
    @if (!isMinimized()) {
      @let view = layout.panelView();
      @switch (view) {
        @case ('raid') {
          <app-raid-list
            [players]="players()"
            [chosen]="chosen()"
            (clicked)="clicked.emit($event)"
          />
        }
        @case ('journal') {
          <app-journal-list
            [fight]="fight()"
            [occurrences]="occurrences()"
            [phases]="phases()"
            [clock]="clock()"
          />
        }
        @default never;
      }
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
    header {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 0.75rem;
      align-items: center;
    }
    h3 {
      margin: 0;
      font-size: 1rem;
      line-height: inherit;
    }
    app-radio-group {
      margin-left: -0.5rem;
      font-weight: 700;
    }
    p {
      flex: 1;
      margin: 0;
      color: var(--text-muted);
      text-align: right;
    }
    button {
      padding: 0.25rem;
      border-color: transparent;
    }
    svg {
      display: block;
      width: 1.125rem;
      fill: none;
      stroke: currentColor;
      stroke-linejoin: round;
      stroke-width: 1.5;
    }
    .filled {
      fill: currentColor;
    }
    :host(:not(.minimized)) header {
      container-type: inline-size;
    }
    /* Always on a line of its own then, or it would jump there while the log has not shown everybody yet. */
    @container (max-width: 24rem) {
      p {
        order: 1;
        flex-basis: 100%;
        text-align: left;
      }
      button {
        margin-left: auto;
      }
    }
    /* A narrow strip next to the drawing, whose text goes from the top to the bottom. */
    @media (min-width: 64rem) {
      :host(.minimized) {
        padding: 1rem 0.5rem;
        writing-mode: vertical-rl;
      }
      :host(.minimized) button {
        order: -1;
      }
    }
  `,
})
export class SidePanel {
  protected readonly layout = inject(ReplayLayout);
  protected readonly isMinimized = this.layout.isPanelMinimized;

  readonly players = input.required<readonly ReplayUnit[]>();
  /** The ID of a player. */
  readonly chosen = input<string>();
  readonly fight = input.required<Fight>();
  /** As in `JournalList`. */
  readonly occurrences = input<readonly Occurrence[]>();
  readonly phases = input.required<readonly PhaseSpan[]>();
  readonly clock = input.required<ReplayClock>();

  /** The visitor clicked on the player with this ID. */
  readonly clicked = output<string>();

  protected readonly views = VIEWS;
  protected readonly title = computed(
    () => VIEWS.find(({ value }) => value === this.layout.panelView())?.name ?? '',
  );

  /** Players whom the log never shows can be alive, or dead since before the pull. */
  protected readonly summary = computed(() => {
    const players = this.players();
    const others = players.filter(({ isDead }) => !isDead);
    const alive = others.filter(({ now }) => now).length;
    const unseen = others.length - alive;
    const summary = `${alive.toString()} of ${players.length.toString()} alive`;
    return unseen > 0 ? `${summary}, ${unseen.toString()} not seen` : summary;
  });
}
