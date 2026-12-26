import { Component, computed, input } from '@angular/core';
import type { ReplayUnit } from './replay';

/** Shows the name and the health of a player or a creature. */
@Component({
  selector: 'app-health-bar',
  template: `
    <span class="name">{{ unit().name }}</span>
    &ngsp;<span class="state">{{ state() }}</span>
    <span class="bar">
      <span [style.width.%]="percentage()" [style.background]="unit().color"></span>
    </span>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.125rem 0.5rem;
      align-items: baseline;
    }
    .name {
      overflow-wrap: anywhere;
    }
    /* As wide as 100%, or a long name would take another line whenever that changes. */
    .state {
      min-width: 3em;
      color: var(--text-muted);
      font-variant-numeric: tabular-nums;
      text-align: right;
    }
    .bar {
      display: block;
      grid-column: 1 / -1;
      height: var(--height, 0.25rem);
      border-radius: 0.125rem;
      background: var(--border);
      overflow: hidden;
      /* The high contrast mode of Windows would remove the colors, and the bar with them. */
      forced-color-adjust: none;
    }
    .bar span {
      display: block;
      height: 100%;
    }
  `,
})
export class HealthBar {
  readonly unit = input.required<ReplayUnit>();

  /** Rounded up, so that 0 means that nothing is left. */
  protected readonly percentage = computed(() => Math.ceil(100 * (this.unit().now?.health ?? 0)));
  protected readonly state = computed(() => {
    const { isDead, now } = this.unit();
    if (isDead) {
      return 'Dead';
    }
    return now ? `${this.percentage().toString()}%` : 'Not seen';
  });
}
