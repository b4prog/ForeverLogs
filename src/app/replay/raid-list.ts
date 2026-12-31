import { Component, computed, input, model, output } from '@angular/core';
import { PanelHeading } from './panel-heading';
import type { ReplayUnit } from './replay';
import { UnitButton } from './unit-button';

/** Lists the raid with the health, the resource and the cast of each player. The visitor can choose one of them. */
@Component({
  selector: 'app-raid-list',
  imports: [PanelHeading, UnitButton],
  host: {
    class: 'glass',
    '[class.big]': 'players().length > 10',
    '[class.minimized]': 'isMinimized()',
  },
  template: `
    <app-panel-heading name="Raid" [(isMinimized)]="isMinimized">
      <p>{{ summary() }}</p>
    </app-panel-heading>
    @if (!isMinimized()) {
      <div class="lines">
        <ul>
          @for (player of players(); track player.id) {
            <li>
              <app-unit-button
                [unit]="player"
                [isChosen]="player.id === chosen()"
                (clicked)="clicked.emit($event)"
              />
            </li>
          }
        </ul>
      </div>
    }
  `,
  styles: `
    :host {
      --other-line: color-mix(in srgb, var(--text) 5%, transparent);
      display: block;
      padding: 1rem;
    }
    p {
      margin: 0;
      color: var(--text-muted);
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
    /* The button already has another background then, and both together would be too much for its text. */
    li:hover {
      --other-line: none;
    }
    @container (min-width: 33rem) {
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
