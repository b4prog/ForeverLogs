import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { NO_SPELL } from './no-spell';
import { SpellIconStore } from './spell-icon-store';
import { addressOfIcon } from './wowhead';

/**
 * Shows the icon of a spell, whose name has to be next to it. The picture comes from Wowhead. Until it is
 * there, and for what has none, this shows a sign of our own.
 */
@Component({
  selector: 'app-spell-icon',
  host: { 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 16 16">
      <path d="M8 2.5 9.5 6.5 13.5 8 9.5 9.5 8 13.5 6.5 9.5 2.5 8 6.5 6.5Z" />
    </svg>
    @if (address(); as address) {
      <!-- Wowhead gets no cookie, and not the address of this page. -->
      <img
        alt=""
        crossorigin="anonymous"
        referrerpolicy="no-referrer"
        loading="lazy"
        [src]="address"
        (error)="missing.set(address)"
      />
    }
  `,
  styles: `
    /* As high as the text next to it, so that no line gets higher. */
    :host {
      display: inline-block;
      position: relative;
      flex: none;
      box-sizing: border-box;
      width: 1.25em;
      height: 1.25em;
      border-radius: 0.125rem;
      background: var(--border);
      color: var(--text-muted);
      vertical-align: -0.3em;
      overflow: hidden;
    }
    svg,
    img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    path {
      fill: currentColor;
    }
  `,
})
export class SpellIcon {
  private readonly store = inject(SpellIconStore);

  /** `NO_SPELL` for what is no spell. */
  readonly spellId = input.required<number>();

  /** The address of a picture that did not load. */
  protected readonly missing = signal<string | undefined>(undefined);
  protected readonly address = computed(() => {
    const icon = this.store.find(this.spellId());
    const address = icon && addressOfIcon(icon);
    return address === this.missing() ? undefined : address;
  });

  constructor() {
    effect(() => {
      if (this.spellId() !== NO_SPELL) {
        void this.store.ask(this.spellId());
      }
    });
  }
}
