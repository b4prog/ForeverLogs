import { signal } from '@angular/core';
import { rangeBetween, type TimeRange } from '../fight/time-range';

/** In pixels. A pointer that moves less while it is pressed only clicks. */
const MIN_DRAG = 5;

/** In `buttons`, this bit is for the left button of a mouse, for a finger and for the tip of a pen. */
const MAIN_BUTTON = 1;

/** Two times in milliseconds, in the order of time. */
export interface Drag {
  from: number;
  to: number;
}

/** Lets the visitor choose a part of the fight by dragging over a chart. */
export class DragRange {
  private pressed?: { pointerId: number; x: number; time: number };
  private readonly dragged = signal<Drag | undefined>(undefined);
  /** What the pointer went over until now. Missing while the visitor does not drag. */
  readonly drag = this.dragged.asReadonly();

  /** The pointer went down at a time. It can leave the chart from now on without ending the drag. */
  press({ button, pointerId, clientX: x }: PointerEvent, time: number, chart: Element): void {
    if (button === 0) {
      this.pressed = { pointerId, x, time };
      chart.setPointerCapture(pointerId);
    }
  }

  move({ pointerId, buttons, clientX }: PointerEvent, time: number): void {
    const { pressed } = this;
    if (pressed?.pointerId !== pointerId) {
      return;
    }
    if ((buttons & MAIN_BUTTON) === 0) {
      // It went up. No other event always tells: not if a menu opens, or if another button is down.
      this.stop();
    } else if (this.drag() || Math.abs(clientX - pressed.x) >= MIN_DRAG) {
      this.dragged.set({
        from: Math.min(pressed.time, time),
        to: Math.max(pressed.time, time),
      });
    }
  }

  /** Ends the drag. Gives what the visitor chose, or nothing if the pointer only clicked. */
  release(duration: number): TimeRange | undefined {
    const drag = this.drag();
    this.stop();
    return drag && rangeBetween(drag.from / 1000, drag.to / 1000, duration);
  }

  /** Forgets the drag without choosing anything. */
  stop(): void {
    this.pressed = undefined;
    this.dragged.set(undefined);
  }
}
