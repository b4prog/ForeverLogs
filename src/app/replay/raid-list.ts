import { Component, computed, input, output } from '@angular/core';
import { CastBar } from './cast-bar';
import { HealthBar } from './health-bar';
import type { ReplayUnit } from './replay';

/** Lists the raid with the health of each player. The visitor can choose one of them. */
@Component({
  selector: 'app-raid-list',
  imports: [CastBar, HealthBar],
  template: `
    <h3>
      Raid <span>{{ summary() }}</span>
    </h3>
    <ul>
      @for (player of players(); track player.id) {
        <li>
          <button
            type="button"
            [attr.aria-pressed]="player.id === chosen()"
            (click)="clicked.emit(player.id)"
          >
            <app-health-bar [unit]="player" />
            <app-cast-bar [cast]="player.cast" />
          </button>
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
      padding: 1rem 0.75rem;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
    }
    h3 {
      display: flex;
      justify-content: space-between;
      margin: 0 0.5rem 0.5rem;
      font-size: 1rem;
      line-height: inherit;
    }
    h3 span {
      color: var(--text-muted);
      font-weight: 400;
      text-align: right;
    }
    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 11rem), 1fr));
      gap: 0 0.5rem;
      margin: 0;
      padding: 0;
      font-size: 0.8125rem;
      list-style: none;
    }
    button {
      width: 100%;
      padding: 0.125rem 0.4375rem 0.3125rem;
      border-color: transparent;
      background: none;
      line-height: 1.375;
      text-align: left;
    }
    button:hover {
      background: var(--page);
    }
    button[aria-pressed='true'] {
      border-color: var(--link);
      box-shadow: inset 0 0 0 1px var(--link);
      font-weight: 700;
    }
  `,
})
export class RaidList {
  readonly players = input.required<readonly ReplayUnit[]>();
  /** The ID of a player. */
  readonly chosen = input<string>();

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
