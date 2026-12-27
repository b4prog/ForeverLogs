import { Component, computed, input, model } from '@angular/core';
import { formatTime } from '../fight/time-range';
import type { PhaseSpan } from '../mechanics/find-phases';
import { ROLE_COLORS } from './replay';
import type { ReplayClock } from './replay-clock';
import { UnitSign } from './unit-sign';

/** In a square of 24 by 24. */
const PLAY = 'M8 5V19L19 12Z';
const PAUSE = 'M7 5H10.5V19H7ZM13.5 5H17V19H13.5Z';

/** How many times as fast as the fight the replay can be. */
const SPEEDS = [0.5, 1, 2, 4];

/** Lets the visitor play a replay, go to any time of it, and change its speed. */
@Component({
  selector: 'app-replay-controls',
  imports: [UnitSign],
  // The pointer that holds the time can be anywhere when it goes up.
  host: {
    '(document:pointerup)': 'release($event)',
    '(document:pointercancel)': 'release($event)',
  },
  template: `
    <button type="button" class="play" (click)="clock().toggle()">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path [attr.d]="clock().isPlaying() ? pause : play" />
      </svg>
      <span class="visually-hidden">{{ clock().isPlaying() ? 'Pause' : 'Play' }}</span>
    </button>
    <div>
      <span class="time">{{ time() }} / {{ end() }}</span>
      @if (phaseNames().length > 0) {
        <div class="names">
          @for (name of phaseNames(); track name) {
            <span [class.current]="name === currentPhase()">{{ name }}</span>
          }
        </div>
      }
    </div>
    <div class="slider">
      <div class="done" [style.width.%]="toPercent(clock().time())"></div>
      @for (phase of phases(); track phase.from) {
        <span
          class="phase"
          [style.left.%]="toPercent(phase.from)"
          [style.right.%]="100 - toPercent(phase.to)"
        ></span>
      }
      @for (death of deaths(); track $index) {
        <app-unit-sign [isDead]="true" [color]="colors.player" [style.left.%]="toPercent(death)" />
      }
      <input
        #input
        type="range"
        step="any"
        aria-label="Time"
        [attr.aria-valuetext]="spokenTime()"
        [max]="clock().duration()"
        [value]="clock().time()"
        (input)="clock().goTo(input.valueAsNumber)"
        (pointerdown)="hold($event)"
        (keydown.arrowLeft)="skip(-1, $event)"
        (keydown.arrowDown)="skip(-1, $event)"
        (keydown.arrowRight)="skip(1, $event)"
        (keydown.arrowUp)="skip(1, $event)"
      />
    </div>
    <fieldset>
      <legend class="visually-hidden">Speed</legend>
      @for (speed of speeds; track speed) {
        <label>
          <input
            type="radio"
            name="speed"
            [checked]="speed === clock().speed()"
            (change)="clock().speed.set(speed)"
          />
          <span>{{ speed }}×</span>
        </label>
      }
    </fieldset>
    <label class="option">
      <input
        #names
        type="checkbox"
        [checked]="hasAllNames()"
        (change)="hasAllNames.set(names.checked)"
      />
      All names
    </label>
    @if (canHaveMechanics()) {
      <label class="option">
        <input
          #mechanics
          type="checkbox"
          [checked]="hasMechanics()"
          (change)="hasMechanics.set(mechanics.checked)"
        />
        Show mechanics
      </label>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1rem;
      align-items: center;
      /* Wide enough to cover the outer lines of the drawing. */
      margin-inline: -0.25rem;
      padding: 0.75rem 0.25rem;
      background: var(--surface);
      font-variant-numeric: tabular-nums;
    }
    .play {
      padding: 0.375rem;
      border-color: transparent;
      border-radius: 50%;
      background: var(--accent);
      color: var(--surface);
    }
    .play:hover {
      background: color-mix(in srgb, var(--accent), var(--text) 20%);
    }
    svg {
      display: block;
      width: 1.5rem;
      fill: currentColor;
    }
    /* As wide as the longest name, so that the slider stays where it is when another phase starts. */
    .names {
      display: grid;
      color: var(--text-muted);
      font-size: 0.875rem;
      line-height: 1.25;
    }
    .names span {
      grid-area: 1 / 1;
      visibility: hidden;
    }
    .names .current {
      visibility: visible;
    }
    /* The ends of the line are those of the fight. The handle sticks out there by half of its width. */
    .slider {
      position: relative;
      flex: 1 1 14rem;
      height: 1.5rem;
      margin-inline: 0.5rem;
    }
    .slider::before,
    .done {
      position: absolute;
      top: calc(50% - 2px);
      width: 100%;
      border-top: 4px solid var(--border);
      content: '';
    }
    .done {
      border-color: var(--accent);
    }
    /* Below the handle. Both colors reach a contrast of 3 on the surface. */
    .phase {
      position: absolute;
      top: calc(50% + 0.5625rem);
      border-top: 4px solid color-mix(in srgb, var(--text-muted) 70%, var(--surface));
    }
    .phase:nth-of-type(even) {
      border-color: var(--text-muted);
    }
    /* A gap, because the high contrast mode of Windows gives all of them the same color. */
    .phase:not(:last-of-type) {
      margin-right: 2px;
    }
    /* Above the handle. */
    app-unit-sign {
      position: absolute;
      bottom: calc(50% + 0.5rem);
      width: 0.625rem;
      height: 0.625rem;
      translate: -50%;
    }
    input[type='range'] {
      position: absolute;
      top: 0;
      left: -0.75rem;
      width: calc(100% + 1.5rem);
      height: 100%;
      margin: 0;
      appearance: none;
      background: none;
      cursor: pointer;
    }
    input[type='range']:focus-visible {
      outline: none;
    }
    /* The border is only visible in the high contrast mode of Windows. It makes the handle easy to grab. */
    input::-webkit-slider-thumb {
      box-sizing: border-box;
      width: 1.5rem;
      height: 1.5rem;
      border: 0.25rem solid transparent;
      border-radius: 50%;
      appearance: none;
      background: var(--accent) padding-box;
    }
    input::-moz-range-thumb {
      box-sizing: border-box;
      width: 1.5rem;
      height: 1.5rem;
      border: 0.25rem solid transparent;
      border-radius: 50%;
      background: var(--accent) padding-box;
    }
    input:focus-visible::-webkit-slider-thumb {
      outline: 2px solid var(--link);
    }
    input:focus-visible::-moz-range-thumb {
      outline: 2px solid var(--link);
    }
    fieldset {
      display: flex;
      margin: 0;
      padding: 0;
      border: none;
    }
    fieldset label {
      position: relative;
    }
    fieldset span {
      display: block;
      position: relative;
      padding: 0.125rem 0.5rem;
      pointer-events: none;
    }
    input[type='radio'] {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      border-radius: 0.375rem;
      appearance: none;
      cursor: pointer;
    }
    input[type='radio']:hover {
      background: var(--border);
    }
    input[type='radio']:checked {
      background: var(--text);
    }
    :checked + span {
      color: var(--page);
    }
    .option {
      display: flex;
      gap: 0.375rem;
      align-items: center;
    }
    .option input {
      width: 1rem;
      height: 1rem;
      margin: 0;
      accent-color: var(--link);
    }
    /* This high contrast mode removes the background that marks the speed. */
    @media (forced-colors: active) {
      input[type='radio']:checked {
        border: 2px solid;
      }
      :checked + span {
        color: inherit;
      }
    }
  `,
})
export class ReplayControls {
  readonly clock = input.required<ReplayClock>();
  /** When the players died, in milliseconds after the pull. */
  readonly deaths = input.required<readonly number[]>();
  /** In the order of time. There are none if the site does not know them. */
  readonly phases = input.required<readonly PhaseSpan[]>();
  readonly hasAllNames = model.required<boolean>();
  /** Whether the drawing has something to show of the mechanics of the boss at any time. */
  readonly canHaveMechanics = input.required<boolean>();
  readonly hasMechanics = model.required<boolean>();

  protected readonly play = PLAY;
  protected readonly pause = PAUSE;
  protected readonly speeds = SPEEDS;
  protected readonly colors = ROLE_COLORS;
  protected readonly time = computed(() => formatTime(this.clock().time() / 1000));
  protected readonly end = computed(() => formatTime(this.clock().duration() / 1000));
  /** Has each name only once, also if the phase comes back. */
  protected readonly phaseNames = computed(() => [
    ...new Set(this.phases().map(({ name }) => name)),
  ]);
  /** The name of the phase that goes on now. */
  protected readonly currentPhase = computed(
    () =>
      this.phases()
        .filter(({ from }) => from <= this.clock().time())
        .at(-1)?.name,
  );
  protected readonly spokenTime = computed(() => {
    const time = `${this.time()} of ${this.end()}`;
    const phase = this.currentPhase();
    return phase ? `${time}, ${phase}` : time;
  });

  /** The ID of the pointer that holds the time. Another finger can touch the page meanwhile. */
  private holder?: number;

  /** Where a time is on the line of the slider. */
  protected toPercent(time: number): number {
    return (100 * time) / Math.max(1, this.clock().duration());
  }

  protected hold({ button, pointerId }: PointerEvent): void {
    if (button === 0 && this.holder === undefined) {
      this.holder = pointerId;
      this.clock().isHeld.set(true);
    }
  }

  protected release({ pointerId }: PointerEvent): void {
    if (pointerId === this.holder) {
      this.holder = undefined;
      this.clock().isHeld.set(false);
    }
  }

  protected skip(seconds: number, event: Event): void {
    event.preventDefault();
    this.clock().goTo(this.clock().time() + 1000 * seconds);
  }
}
