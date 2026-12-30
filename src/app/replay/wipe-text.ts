import { Component, computed, input, output } from '@angular/core';
import { formatTime } from '../fight/time-range';
import type { WipeSummary } from '../mechanics/summarize-wipe';
import { SpellIcon } from '../spell-icon/spell-icon';
import type { Players } from './describe-line';
import { describeWipe } from './describe-wipe';

/** Tells in a few words what cost lives in a wipe. A click on a name in it goes to the first time that it did. */
@Component({
  selector: 'app-wipe-text',
  imports: [SpellIcon],
  template: `
    @for (sentence of sentences(); track $index) {
      <p>
        {{ sentence.words }}
        @for (cause of sentence.causes; track $index) {
          &ngsp;
          <!-- The number is in the button too, so that it follows the last word of a long name. -->
          <button
            type="button"
            [title]="'Go to ' + formatTime(cause.time / 1000)"
            (click)="clicked.emit(cause.time)"
          >
            <app-spell-icon [spellId]="cause.spellId" /><span>{{ cause.name }}</span
            >{{ cause.lives && ' ' + cause.lives }}{{ $last ? '.' : ',' }}
          </button>
        }
      </p>
    }
  `,
  styles: `
    :host {
      font-size: 0.875rem;
      line-height: 1.5;
    }
    p {
      margin: 0;
    }
    button {
      padding: 0;
      border: none;
      background: none;
      text-align: left;
    }
    app-spell-icon {
      margin-right: 0.25rem;
    }
    span {
      color: var(--link);
      text-decoration: underline;
    }
  `,
})
export class WipeText {
  readonly summary = input.required<WipeSummary>();
  readonly players = input.required<Players>();
  /** The visitor wants to see something in the replay. Has its time, in milliseconds after the pull. */
  readonly clicked = output<number>();

  protected readonly formatTime = formatTime;
  protected readonly sentences = computed(() => describeWipe(this.summary(), this.players()));
}
