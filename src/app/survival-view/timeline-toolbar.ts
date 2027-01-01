import { Component, computed, input } from '@angular/core';
import { isWholeFight } from '../fight/time-range';
import { FilterSelect } from '../shared/filter-select';
import { nameWindow } from './list-charts';
import { type HealthUnit, type SurvivalChoices, WINDOWS } from './survival-choices';

const HEALTH_UNITS: readonly { id: HealthUnit; name: string }[] = [
  { id: 'points', name: 'Health in points' },
  { id: 'percent', name: 'Health in percent' },
  { id: 'hidden', name: 'No health' },
];

/** Has the controls of the timeline: what it shows, which part of the fight, and the steps to the next hit or death. */
@Component({
  selector: 'app-timeline-toolbar',
  imports: [FilterSelect],
  template: `
    @let choices = this.choices();
    <div role="group" aria-label="Part of the fight">
      <button type="button" aria-label="Zoom in" title="Zoom in" (click)="choices.zoom(0.5)">
        +
      </button>
      <button
        type="button"
        aria-label="Zoom out"
        title="Zoom out"
        [disabled]="isWhole()"
        (click)="choices.zoom(2)"
      >
        −
      </button>
      <button
        type="button"
        aria-label="Earlier"
        title="Earlier"
        [disabled]="choices.range().from === 0"
        (click)="choices.move(-0.5)"
      >
        ←
      </button>
      <button
        type="button"
        aria-label="Later"
        title="Later"
        [disabled]="isAtEnd()"
        (click)="choices.move(0.5)"
      >
        →
      </button>
      <button type="button" [disabled]="isWhole()" (click)="choices.showWholeFight()">
        Whole fight
      </button>
    </div>
    <div role="group" aria-label="Hits">
      <button
        type="button"
        aria-label="Previous hit"
        title="Previous hit"
        [disabled]="!choices.previousHit()"
        (click)="openHit(choices.previousHit())"
      >
        ←
      </button>
      <span aria-hidden="true">Hit</span>
      <button
        type="button"
        aria-label="Next hit"
        title="Next hit"
        [disabled]="!choices.nextHit()"
        (click)="openHit(choices.nextHit())"
      >
        →
      </button>
    </div>
    @if (choices.deaths().length > 0) {
      <div role="group" aria-label="Deaths">
        <button
          type="button"
          aria-label="Previous death"
          title="Previous death"
          [disabled]="!choices.previousDeath()"
          (click)="openDeath(choices.previousDeath())"
        >
          ←
        </button>
        <span aria-hidden="true">Death</span>
        <button
          type="button"
          aria-label="Next death"
          title="Next death"
          [disabled]="!choices.nextDeath()"
          (click)="openDeath(choices.nextDeath())"
        >
          →
        </button>
      </div>
    }
    <div role="group" aria-label="What the timeline shows" class="filters">
      <app-filter-select
        label="Attacks of"
        usual="All enemies"
        [isPlain]="true"
        [options]="choices.sources()"
        [selected]="choices.source()?.id"
        (chosen)="choices.chooseSource($event)"
      />
      <app-filter-select
        label="Ability"
        usual="All abilities"
        [isPlain]="true"
        [options]="choices.abilities()"
        [selected]="choices.ability()?.id"
        (chosen)="choices.chooseAbility($event)"
      />
      <app-filter-select
        label="Damage per second"
        [isPlain]="true"
        [options]="windows"
        [selected]="choices.window().toString()"
        (chosen)="chooseWindow($event)"
      />
      <app-filter-select
        label="Health"
        [isPlain]="true"
        [options]="healthUnits"
        [selected]="choices.healthUnit()"
        (chosen)="chooseHealthUnit($event)"
      />
      @if (choices.healthUnit() !== 'hidden') {
        <label>
          <input
            type="checkbox"
            [checked]="choices.hasShields()"
            (change)="choices.toggleShields()"
          />
          Shields
        </label>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1.25rem;
      align-items: center;
    }
    div {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
      align-items: center;
    }
    .filters {
      gap: 0.5rem;
      margin-left: auto;
    }
    button {
      min-width: 2rem;
      height: 2rem;
      padding: 0 0.5rem;
      border-radius: 0.5rem;
      font-size: 0.875rem;
    }
    button:disabled {
      opacity: 0.4;
      cursor: default;
    }
    span,
    label {
      font-size: 0.875rem;
    }
    label {
      display: flex;
      gap: 0.375rem;
      align-items: center;
      min-height: 2rem;
    }
  `,
})
export class TimelineToolbar {
  readonly choices = input.required<SurvivalChoices>();

  protected readonly healthUnits = HEALTH_UNITS;
  protected readonly windows = WINDOWS.map((window) => ({
    id: window.toString(),
    name: window === 0 ? 'No damage per second' : `Per second over ${nameWindow(window)}`,
  }));

  protected readonly isWhole = computed(() =>
    isWholeFight(this.choices().range(), this.choices().duration()),
  );
  protected readonly isAtEnd = computed(
    () => this.choices().range().to * 1000 + 1000 > this.choices().duration(),
  );

  protected openHit(cover: ReturnType<SurvivalChoices['nextHit']>): void {
    if (cover) {
      this.choices().showHit(cover);
    }
  }

  protected openDeath(death: ReturnType<SurvivalChoices['nextDeath']>): void {
    if (death) {
      this.choices().showDeath(death);
    }
  }

  protected chooseWindow(window?: string): void {
    this.choices().chooseWindow(Number(window));
  }

  protected chooseHealthUnit(unit?: string): void {
    const chosen = HEALTH_UNITS.find(({ id }) => id === unit);
    this.choices().chooseHealthUnit(chosen?.id ?? 'points');
  }
}
