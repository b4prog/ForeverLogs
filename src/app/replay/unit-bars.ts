import { Component, computed, input } from '@angular/core';
import { ClassIcon } from '../class-icon/class-icon';
import { CastBar } from './cast-bar';
import type { ReplayUnit } from './replay';
import { StateBars, toPercentage } from './state-bars';

/**
 * Shows the name of a player or a creature, and the class of a player, with its health, its resource and its cast, one bar under the
 * other. Next to them is the target of the cast, with its own health and resource. Its place stays empty without one, or the bars would
 * change their length all the time.
 */
@Component({
  selector: 'app-unit-bars',
  imports: [CastBar, ClassIcon, StateBars],
  template: `
    <span class="box">
      <span class="title">
        <span class="name">
          @if (unit().playerClass; as playerClass) {
            <app-class-icon [playerClass]="playerClass" />
          }
          {{ unit().name }}
          @if (unit().playerClass; as playerClass) {
            <span class="visually-hidden">{{ playerClass }}</span>
          }
        </span>
        &ngsp;<span class="state">{{ state() }}</span>
      </span>
      <app-state-bars
        [now]="unit().now"
        [color]="unit().color"
        [isPlayer]="unit().role === 'player'"
      />
      &ngsp;<app-cast-bar [cast]="unit().cast" />
    </span>
    @if (unit().target; as target) {
      &ngsp;<span class="target">
        <span aria-hidden="true" class="arrow" [style.color]="target.color">→</span>
        &ngsp;<span class="visually-hidden">on</span> &ngsp;<span class="box">
          <span class="target-name">{{ target.name }}</span>
          @if (target.now; as now) {
            &ngsp;<span class="visually-hidden">{{ toPercentage(now.health) }}%</span>
            &ngsp;<app-state-bars [now]="now" [color]="target.color" />
          }
        </span>
      </span>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr) min(43%, 11rem);
      gap: 0.375rem;
    }
    /* One for the unit, and one for its target. */
    .box {
      box-sizing: border-box;
      min-width: 0;
      padding: 0.0625rem 0.375rem 0.25rem;
      border: 1px solid var(--frame, var(--border));
      border-radius: 0.25rem;
      box-shadow: inset 0 0 0 1px var(--frame, transparent);
    }
    .title {
      display: flex;
      gap: 0.375rem;
      align-items: baseline;
      justify-content: space-between;
      margin-bottom: 0.125rem;
      white-space: nowrap;
    }
    /* Everybody has a single line, so that all frames have the same height. */
    .name {
      overflow: hidden;
      text-overflow: ellipsis;
    }
    app-class-icon {
      margin-right: 0.125rem;
    }
    .state {
      flex: none;
      color: var(--text-muted);
      font-variant-numeric: tabular-nums;
    }
    /* The arrow is between the boxes. Only the box of the unit shows that the visitor chose it. */
    .target {
      --frame: initial;
      --height: 0.25rem;
      display: grid;
      grid-template-columns: 0.75rem minmax(0, 1fr);
      gap: 0.25rem;
      align-items: center;
      font-size: 0.75rem;
      font-weight: 400;
      line-height: 0.875rem;
    }
    /* As high as the other one, which has room for a name of two lines and its bars. */
    .target .box {
      display: flex;
      flex-direction: column;
      justify-content: center;
      height: 100%;
    }
    .target-name {
      display: -webkit-box;
      margin-bottom: 0.125rem;
      overflow: hidden;
      overflow-wrap: anywhere;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }
    .arrow {
      font-weight: 700;
      forced-color-adjust: none;
    }
  `,
})
export class UnitBars {
  readonly unit = input.required<ReplayUnit>();

  protected readonly toPercentage = toPercentage;
  protected readonly percentage = computed(() => toPercentage(this.unit().now?.health ?? 0));
  protected readonly state = computed(() => {
    const { isDead, now } = this.unit();
    if (isDead) {
      return 'Dead';
    }
    return now ? `${this.percentage().toString()}%` : 'Not seen';
  });
}
