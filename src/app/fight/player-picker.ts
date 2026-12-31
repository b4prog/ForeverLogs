import { Component, computed, ElementRef, inject, input, output, viewChild } from '@angular/core';
import { ClassIcon } from '../class-icon/class-icon';
import type { Player } from '../combat-log/fight';
import { namePlayer } from './name-player';

/** Lets the visitor choose several players, such as to compare them on a chart. */
@Component({
  selector: 'app-player-picker',
  imports: [ClassIcon],
  host: {
    // In Safari, a click does not focus a checkbox but what is around it. That has to be a part of the list,
    // which would close before the click otherwise.
    tabindex: '-1',
    '(document:click)': 'closeOutside($event)',
    '(focusout)': 'leave($event)',
    '(keydown.escape)': 'close()',
  },
  template: `
    <details #details>
      <summary #summary>
        <span class="label">{{ label() }}</span>
        <span class="field">{{ count() }}</span>
      </summary>
      <div class="panel floating">
        <fieldset>
          <legend>{{ hasLimit() ? 'Up to ' + max() + ' players' : 'Players' }}</legend>
          @for (player of players(); track player.guid) {
            <label>
              <input
                #box
                type="checkbox"
                [checked]="selected().includes(player.guid)"
                [disabled]="isFull() && !selected().includes(player.guid)"
                (change)="change(player.guid, box.checked)"
              />
              @if (player.playerClass; as playerClass) {
                <app-class-icon [playerClass]="playerClass" />
              }
              <span>
                {{ namePlayer(player.name) }}
                @if (player.playerClass; as playerClass) {
                  <span class="visually-hidden">{{ playerClass }}</span>
                }
              </span>
            </label>
          }
        </fieldset>
      </div>
    </details>
    <!-- Not in the summary, which is a button itself. -->
    @if (selected().length > 0) {
      <button
        type="button"
        [attr.aria-label]="clearLabel()"
        [title]="clearLabel()"
        (click)="clear()"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3L13 13M13 3L3 13" /></svg>
      </button>
    }
  `,
  styles: `
    :host {
      display: block;
      position: relative;
    }
    /* Looks like the filters next to it, but most names of the list fit on a line. */
    summary {
      display: grid;
      gap: 0.25rem;
      min-width: 15rem;
      list-style: none;
      cursor: pointer;
    }
    summary::-webkit-details-marker {
      display: none;
    }
    .label,
    legend {
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    .field {
      display: flex;
      box-sizing: border-box;
      align-items: center;
      justify-content: space-between;
      height: 2.25rem;
      padding: 0 0.9375rem 0 0.75rem;
      border: 1px solid var(--text-muted);
      border-radius: 0.625rem;
      background: var(--field);
    }
    summary:hover .field {
      background: var(--border);
    }
    /* The arrow of the list. */
    .field::after {
      width: 0.375rem;
      height: 0.375rem;
      margin-top: -0.25rem;
      border: solid var(--text);
      border-width: 0 2px 2px 0;
      content: '';
      rotate: 45deg;
    }
    /* Above the chart and the names of the table, which stay in sight while it scrolls. */
    .panel {
      position: absolute;
      z-index: 3;
      top: calc(100% + 0.375rem);
      left: 0;
      box-sizing: border-box;
      min-width: 100%;
      max-height: 22rem;
      padding: 0.75rem;
      overflow-y: auto;
    }
    fieldset {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: none;
    }
    legend {
      padding: 0 0 0.25rem;
    }
    label {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      padding-block: 0.1875rem;
      cursor: pointer;
    }
    label:has(:disabled) {
      color: var(--text-muted);
      cursor: default;
    }
    input {
      flex: none;
      width: 1rem;
      height: 1rem;
      margin: 0;
      accent-color: var(--accent);
    }
    /* Lies on the field, next to its arrow. */
    button {
      display: grid;
      position: absolute;
      right: 2rem;
      bottom: 0.3125rem;
      place-items: center;
      width: 1.625rem;
      height: 1.625rem;
      padding: 0;
      border-color: transparent;
      background: none;
    }
    button:hover {
      background: var(--border);
    }
    svg {
      width: 0.75rem;
      height: 0.75rem;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-width: 2;
    }
  `,
})
export class PlayerPicker {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly details = viewChild.required<ElementRef<HTMLDetailsElement>>('details');
  private readonly summary = viewChild.required<ElementRef<HTMLElement>>('summary');

  readonly label = input.required<string>();
  /** What it means if nobody is chosen, such as `Whole raid`. */
  readonly nobody = input.required<string>();
  /** The name of the button that removes all players. */
  readonly clearLabel = input.required<string>();
  readonly players = input.required<readonly Player[]>();
  /** The GUIDs of the chosen players, in the order in which the visitor chose them. */
  readonly selected = input.required<readonly string[]>();
  /** How many players the visitor can choose. Missing if there is no limit. */
  readonly max = input(Infinity);

  /** The visitor chose other players. It has the GUIDs of all of them. */
  readonly chosen = output<string[]>();

  protected readonly namePlayer = namePlayer;
  protected readonly hasLimit = computed(() => Number.isFinite(this.max()));
  protected readonly isFull = computed(() => this.selected().length >= this.max());
  protected readonly count = computed(() => {
    const { length } = this.selected();
    return length === 0
      ? this.nobody()
      : `${length.toString()} ${length === 1 ? 'player' : 'players'}`;
  });

  protected change(guid: string, isChosen: boolean): void {
    const others = this.selected().filter((other) => other !== guid);
    this.chosen.emit(isChosen ? [...others, guid] : others);
  }

  protected clear(): void {
    this.chosen.emit([]);
    this.details().nativeElement.open = false;
    // The button that has the focus disappears.
    this.summary().nativeElement.focus();
  }

  protected close(): void {
    const details = this.details().nativeElement;
    if (details.open) {
      details.open = false;
      this.summary().nativeElement.focus();
    }
  }

  /** A click elsewhere closes the list, and leaves the focus where it is. */
  protected closeOutside(event: Event): void {
    if (!event.composedPath().includes(this.host.nativeElement)) {
      this.details().nativeElement.open = false;
    }
  }

  /** The Tab key can leave the list, which would hide what has the focus then. */
  protected leave({ relatedTarget }: FocusEvent): void {
    if (relatedTarget instanceof Node && !this.host.nativeElement.contains(relatedTarget)) {
      this.details().nativeElement.open = false;
    }
  }
}
