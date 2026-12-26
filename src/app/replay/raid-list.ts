import { Component, computed, input, model, output } from '@angular/core';
import type { ReplayUnit } from './replay';
import { UnitBars } from './unit-bars';

/** Lists the raid with the health, the resource and the cast of each player. The visitor can choose one of them. */
@Component({
  selector: 'app-raid-list',
  imports: [UnitBars],
  host: { '[class.big]': 'players().length > 10', '[class.minimized]': 'isMinimized()' },
  template: `
    <header>
      <h3>
        Raid <span>{{ summary() }}</span>
      </h3>
      <button type="button" class="toggle" (click)="isMinimized.set(!isMinimized())">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2 3H14V13H2ZM10 3V13" />
          @if (!isMinimized()) {
            <path class="filled" d="M10 3H14V13H10Z" />
          }
        </svg>
        <span class="visually-hidden">{{ isMinimized() ? 'Show' : 'Minimize' }} the raid</span>
      </button>
    </header>
    @if (!isMinimized()) {
      <div class="lines">
        <ul>
          @for (player of players(); track player.id) {
            <li>
              <button
                type="button"
                [attr.aria-pressed]="player.id === chosen()"
                (click)="clicked.emit(player.id)"
              >
                <app-unit-bars [unit]="player" />
              </button>
            </li>
          }
        </ul>
      </div>
    }
  `,
  styles: `
    :host {
      --other-line: color-mix(in srgb, var(--surface), var(--text) 5%);
      display: block;
      padding: 1rem;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
    }
    header {
      display: flex;
      gap: 0.75rem;
      align-items: center;
    }
    h3 {
      display: flex;
      flex: 1;
      gap: 0.75rem;
      justify-content: space-between;
      margin: 0;
      font-size: 1rem;
      line-height: inherit;
    }
    h3 span {
      color: var(--text-muted);
      font-weight: 400;
      text-align: right;
    }
    /* The backgrounds of the lines go a bit further than the heading. */
    .lines {
      container-type: inline-size;
      margin: 0.5rem -0.375rem 0;
    }
    /* Never more than two columns, because the bars need room for the names of spells and targets. */
    ul {
      display: grid;
      grid-template-columns: repeat(var(--columns, 1), minmax(0, 1fr));
      margin: 0;
      padding: 0;
      font-size: 0.8125rem;
      list-style: none;
    }
    li {
      padding-inline: 0.375rem;
    }
    li:nth-child(even) {
      background: var(--other-line);
    }
    @container (min-width: 37.5rem) {
      ul {
        --columns: 2;
      }
      /* Both players of a line have the same background. */
      li:nth-child(4n + 2) {
        background: none;
      }
      li:nth-child(4n + 3) {
        background: var(--other-line);
      }
    }
    .toggle {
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
    li button {
      width: 100%;
      padding: 0.125rem 0;
      border-width: 0;
      background: none;
      line-height: 1.375;
      text-align: left;
    }
    li button:hover {
      background: var(--page);
    }
    button[aria-pressed='true'] {
      --frame: var(--link);
      font-weight: 700;
    }
    @media (min-width: 64rem) {
      /* The same as above. This is the only way to have a large raid next to the drawing. */
      :host(.big) ul {
        --columns: 2;
      }
      :host(.big) li:nth-child(4n + 2) {
        background: none;
      }
      :host(.big) li:nth-child(4n + 3) {
        background: var(--other-line);
      }
      /* A narrow strip, whose text goes from the top to the bottom. */
      :host(.minimized) {
        padding: 1rem 0.5rem;
        writing-mode: vertical-rl;
      }
      :host(.minimized) .toggle {
        order: -1;
      }
    }
  `,
})
export class RaidList {
  readonly players = input.required<readonly ReplayUnit[]>();
  /** The ID of a player. */
  readonly chosen = input<string>();

  /** Whether only the heading is left. */
  readonly isMinimized = model(false);

  /** The visitor clicked on the player with this ID. */
  readonly clicked = output<string>();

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
