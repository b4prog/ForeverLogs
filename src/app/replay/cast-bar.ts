import { Component, computed, input } from '@angular/core';
import type { CastMoment, CastState } from '../combat-log/cast-track';
import { SpellIcon } from '../spell-icon/spell-icon';

/** In milliseconds. For this long, a cast that a unit has just finished stands out. */
const GLOW = 1000;

/** What only the bar tells, for those who do not see it. */
const VERBS: Readonly<Record<CastState, string>> = {
  casting: 'casting',
  channeling: 'channeling',
  finished: 'has cast',
  unfinished: 'began',
  interrupted: 'began',
};

const NOTES: Readonly<Partial<Record<CastState, string>>> = {
  unfinished: 'not finished',
  interrupted: 'interrupted',
};

/**
 * Shows what a player or a creature casts, or what it cast a short time ago. It takes the same place if that
 * is nothing, or whatever is under it would move all the time.
 */
@Component({
  selector: 'app-cast-bar',
  imports: [SpellIcon],
  host: { '[class]': 'cast()?.state' },
  template: `
    @if (cast(); as cast) {
      <span class="bar" [style.background-size]="filling()" [style.opacity]="glow()"></span>
      &ngsp;<span class="spells">
        <span class="visually-hidden">{{ verbs[cast.state] }}</span>
        @for (spell of cast.spells; track spell.id; let isLast = $last) {
          &ngsp;<app-spell-icon [spellId]="spell.id" />&ngsp;{{ spell.name }}{{ isLast ? '' : ',' }}
        }
      </span>
      @if (notes[cast.state]; as note) {
        <span class="note">{{ note }}</span>
      }
    }
  `,
  styles: `
    :host {
      position: relative;
      display: flex;
      gap: 0.375rem;
      height: 1.0625rem;
      padding-inline: 0.25rem;
      color: var(--text-muted);
      font-size: 0.75rem;
      font-weight: 400;
      line-height: 1.0625rem;
      white-space: nowrap;
    }
    :host(.casting),
    :host(.channeling) {
      color: var(--text);
    }
    .bar {
      position: absolute;
      inset: 0;
      border-radius: 0.125rem;
      background-repeat: no-repeat;
    }
    :host(.finished) .bar {
      background-color: var(--cast);
    }
    /* It ends with a line, because nobody could see well enough where the pale filling ends. */
    :host(.casting) .bar,
    :host(.channeling) .bar {
      box-shadow: inset 0 0 0 1px var(--border);
      background-image: linear-gradient(to left, var(--accent) 2px, var(--cast) 2px);
    }
    .spells,
    .note {
      position: relative;
    }
    .spells {
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .note {
      font-style: italic;
    }
    /* The high contrast mode of Windows would remove the filling, and hide the rest of it behind the text. */
    @media (forced-colors: active) {
      :host,
      :host(.casting),
      :host(.channeling) {
        color: CanvasText;
        forced-color-adjust: none;
      }
    }
  `,
})
export class CastBar {
  readonly cast = input<CastMoment>();

  protected readonly verbs = VERBS;
  protected readonly notes = NOTES;
  /** The size of the filling, which does not move anything else on the page. */
  protected readonly filling = computed(
    () => `${(100 * (this.cast()?.progress ?? 0)).toFixed(1)}% 100%`,
  );
  /** A player can cast the same spell again and again. Without this, nobody would notice it. */
  protected readonly glow = computed(() => {
    const cast = this.cast();
    return cast?.state === 'finished' ? Math.max(0, 1 - cast.age / GLOW) : 1;
  });
}
