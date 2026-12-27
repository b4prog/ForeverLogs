import { Component, inject, input, model } from '@angular/core';
import { ReplayLayout } from './replay-layout';

/** The heading of a panel of the replay, with the button that leaves only this heading of it. */
@Component({
  selector: 'app-panel-heading',
  host: { '[class.strip]': 'layout.hasOnlyHeadings()' },
  template: `
    <h3>{{ name() }}</h3>
    <ng-content />
    <button type="button" (click)="isMinimized.set(!isMinimized())">
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M2 3H14V13H2ZM10 3V13" />
        @if (!isMinimized()) {
          <path class="filled" d="M10 3H14V13H10Z" />
        }
      </svg>
      <span class="visually-hidden">
        {{ isMinimized() ? 'Show' : 'Minimize' }} the {{ name().toLowerCase() }}
      </span>
    </button>
  `,
  styles: `
    :host {
      display: flex;
      gap: 0.75rem;
      align-items: center;
    }
    h3 {
      flex: 1;
      margin: 0;
      font-size: 1rem;
      line-height: inherit;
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
    /* The text goes from the top to the bottom then: see ReplayStage. */
    @media (min-width: 64rem) {
      :host(.strip) button {
        order: -1;
      }
    }
  `,
})
export class PanelHeading {
  protected readonly layout = inject(ReplayLayout);

  /** What the panel has, such as `Raid`. */
  readonly name = input.required<string>();
  readonly isMinimized = model.required<boolean>();
}
