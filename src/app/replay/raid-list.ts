import { Component, input, output } from '@angular/core';
import type { ReplayUnit } from './replay';
import { UnitButton } from './unit-button';

/** Lists the raid with the health, the resource and the cast of each player. The visitor can choose one of them. */
@Component({
  selector: 'app-raid-list',
  imports: [UnitButton],
  host: { '[class.big]': 'players().length > 10' },
  template: `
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
  `,
  styles: `
    /* The backgrounds of the lines go a bit further than what is around the list. */
    :host {
      --other-line: color-mix(in srgb, var(--surface), var(--text) 5%);
      display: block;
      container-type: inline-size;
      margin-inline: -0.375rem;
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
    /* The same as above. This is the only way to have a large raid next to the drawing. */
    @media (min-width: 64rem) {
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

  /** The visitor clicked on the player with this ID. */
  readonly clicked = output<string>();
}
