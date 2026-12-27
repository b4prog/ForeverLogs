import { computed, effect, linkedSignal, type Signal, signal } from '@angular/core';

/**
 * In milliseconds. The browser can take longer to show the next picture, such as when the page was in the
 * background. The replay waits then, so that the visitor does not miss anything.
 */
const MAX_STEP = 250;

/**
 * The time that a replay shows. It goes on by itself while the replay plays. All times are in milliseconds
 * after the pull.
 *
 * It uses an effect, so a component has to create it together with its own fields.
 */
export class ReplayClock {
  /** The end of the replay. */
  readonly duration: Signal<number>;
  readonly time: Signal<number>;
  readonly isPlaying = signal(false);
  /** Whether the replay waits, because the visitor looks for another time. */
  readonly isHeld = signal(false);
  /** How many times as fast as the fight. */
  readonly speed = signal(1);
  /** Grows each time that the visitor goes to another time or plays the replay, but not while it goes on by itself. */
  readonly jumps = signal(0);
  private readonly currentTime;
  private readonly isAtEnd = computed(() => this.time() >= this.duration());

  /** The replay goes to the start each time that this changes. */
  constructor(duration: Signal<number>, start: Signal<number>) {
    this.duration = duration;
    this.currentTime = linkedSignal(() => start());
    this.time = this.currentTime.asReadonly();
    effect((onCleanup) => {
      if (this.isPlaying() && !this.isHeld()) {
        onCleanup(this.run());
      }
    });
  }

  /** Plays the replay, or pauses it. After the end, it plays again from the pull. */
  toggle(): void {
    if (!this.isPlaying()) {
      this.goTo(this.isAtEnd() ? 0 : this.time());
    }
    this.isPlaying.update((isPlaying) => !isPlaying);
  }

  goTo(time: number): void {
    this.jumps.update((count) => count + 1);
    this.show(time);
  }

  private show(time: number): void {
    this.currentTime.set(Math.max(0, Math.min(time, this.duration())));
  }

  /** Goes on with each picture that the browser shows. Gives a function that stops it. */
  private run(): () => void {
    let last = performance.now();
    const step = () => {
      const now = performance.now();
      this.show(this.time() + Math.min(now - last, MAX_STEP) * this.speed());
      last = now;
      if (this.isAtEnd()) {
        this.isPlaying.set(false);
      } else {
        frame = requestAnimationFrame(step);
      }
    };
    let frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }
}
