import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  Injector,
  model,
  viewChild,
} from '@angular/core';

/** How many times as large as the whole room the buttons can make the drawing. */
const STEPS = [1, 1.5, 2, 3, 4, 6, 8];
const LARGEST = 8;

/** In pixels. A wheel turns by more than that at once, which would be too fast. */
const LARGEST_TURN = 25;
/** In pixels, for the browsers that count the turn of a wheel in lines. */
const LINE = 16;

/** The bit of the main button in `MouseEvent.buttons`. */
const MAIN_BUTTON = 1;

interface Point {
  x: number;
  y: number;
}

/**
 * Shows a drawing as large as it fits, and lets the visitor zoom in. The place around the drawing then
 * becomes a part of the view, which scrolls: this way, fingers, trackpads and the keyboard can move the
 * drawing without any code. A mouse can also drag it. The drawing needs `--ratio`, its width by its height.
 */
@Component({
  selector: 'app-room-view',
  template: `
    <div
      #view
      class="view"
      [class.zoomed]="isZoomed()"
      [attr.tabindex]="isZoomed() ? 0 : null"
      [attr.role]="isZoomed() ? 'group' : null"
      [attr.aria-label]="isZoomed() ? 'Part of the room' : null"
      (wheel)="turn($event)"
      (scroll)="middle = toPart(findMiddle())"
      (pointerdown)="hold($event)"
      (pointermove)="drag($event)"
      (pointerup)="release()"
      (pointercancel)="release()"
    >
      <div #sheet class="sheet" [style.--zoom]="zoom()">
        <ng-content />
      </div>
    </div>
    <div class="buttons floating" role="group" aria-label="Zoom">
      <button type="button" [attr.aria-disabled]="!isZoomed()" (click)="step(-1)">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8H13" /></svg>
        <span class="visually-hidden">Zoom out</span>
      </button>
      <button type="button" class="whole" [attr.aria-disabled]="!isZoomed()" (click)="zoomTo(1)">
        {{ percentage() }}% <span class="visually-hidden">zoom, show the whole room</span>
      </button>
      <button type="button" [attr.aria-disabled]="isLargest()" (click)="step(1)">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8H13M8 3V13" /></svg>
        <span class="visually-hidden">Zoom in</span>
      </button>
    </div>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
    }
    /* As high as the whole room, also while the drawing is larger. */
    .view {
      width: 100%;
      max-height: var(--plan-height);
      aspect-ratio: var(--ratio);
      border-radius: 0.75rem;
      background: var(--solid);
    }
    /* Only now, because the outer lines and names of the whole room can stick out of it. */
    .zoomed {
      --cursor: grab;
      overflow: auto;
      cursor: grabbing;
    }
    /* Not calc(var(--zoom) * min(…)): Safari would then multiply the width by the zoom of the page once more. */
    .sheet {
      width: min(var(--zoom) * 100%, var(--zoom) * var(--ratio) * var(--plan-height));
      margin-inline: auto;
    }
    .buttons {
      position: absolute;
      top: 0.5rem;
      right: 0.5rem;
      z-index: 1;
      display: flex;
      border-radius: 0.625rem;
    }
    /* On a small screen, they would hide too much of the room. */
    @media (max-width: 40rem) {
      .buttons {
        position: static;
        width: fit-content;
        margin: 0.5rem 0 0 auto;
      }
    }
    button {
      min-width: 1.75rem;
      height: 1.75rem;
      padding: 0 0.375rem;
      border: none;
      border-radius: 0.5625rem;
      background: none;
      font-size: 0.8125rem;
      font-variant-numeric: tabular-nums;
    }
    button:hover {
      background: var(--border);
    }
    button[aria-disabled='true'] {
      background: none;
      color: var(--text-muted);
      cursor: default;
    }
    .whole {
      min-width: 3.25rem;
    }
    svg {
      display: block;
      width: 1rem;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-width: 2;
    }
  `,
})
export class RoomView {
  private readonly injector = inject(Injector);
  private readonly view = viewChild.required<ElementRef<HTMLElement>>('view');
  private readonly sheet = viewChild.required<ElementRef<HTMLElement>>('sheet');

  /** How many times as large as the whole room the drawing is. */
  readonly zoom = model(1);

  protected readonly isZoomed = computed(() => this.zoom() > 1);
  protected readonly isLargest = computed(() => this.zoom() >= LARGEST);
  protected readonly percentage = computed(() => Math.round(100 * this.zoom()));

  /** What is in the middle of the view, as a part of the drawing from 0 to 1. */
  protected middle?: Point;
  /** Where the mouse has held the drawing since the last move, and the ID of its pointer. */
  private held?: Point & { pointerId: number };

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      // The view gets another size with the window, or if the visitor minimizes the raid.
      const observer = new ResizeObserver(() => {
        if (this.middle) {
          this.scrollTo(this.middle, this.findMiddle());
        }
      });
      observer.observe(this.view().nativeElement);
      destroyRef.onDestroy(() => {
        observer.disconnect();
      });
    });
  }

  protected step(direction: 1 | -1): void {
    const zoom = this.zoom();
    const larger = STEPS.find((step) => step > zoom);
    const smaller = STEPS.filter((step) => step < zoom).at(-1);
    this.zoomTo((direction === 1 ? larger : smaller) ?? zoom);
  }

  /** Keeps what is at a point of the window where it is, or else what is in the middle of the view. */
  protected zoomTo(zoom: number, point = this.findMiddle()): void {
    const part = this.toPart(point);
    this.zoom.set(Math.min(LARGEST, Math.max(1, zoom)));
    afterNextRender(
      () => {
        this.scrollTo(part, point);
        // Nothing scrolls if the view stays at an edge, although it shows another part now.
        this.middle = this.toPart(this.findMiddle());
      },
      { injector: this.injector },
    );
  }

  /** Without a key, the wheel scrolls the page. Browsers tell that Ctrl is down if fingers pinch a trackpad. */
  protected turn(event: WheelEvent): void {
    if (!event.ctrlKey && !event.metaKey) {
      return;
    }
    event.preventDefault();
    const pixels =
      event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE * event.deltaY : event.deltaY;
    const turn = Math.max(-LARGEST_TURN, Math.min(LARGEST_TURN, pixels));
    this.zoomTo(this.zoom() * Math.exp(-turn / 100), { x: event.clientX, y: event.clientY });
  }

  /** Fingers scroll the view by themselves. */
  protected hold({ button, pointerId, pointerType, clientX, clientY }: PointerEvent): void {
    if (this.isZoomed() && button === 0 && pointerType === 'mouse') {
      this.held = { x: clientX, y: clientY, pointerId };
    }
  }

  protected drag({ buttons, pointerId, clientX, clientY }: PointerEvent): void {
    if (this.held?.pointerId !== pointerId) {
      return;
    }
    // The view does not get to know of a button that goes up outside of it before the first move.
    if ((buttons & MAIN_BUTTON) === 0) {
      this.release();
      return;
    }
    const view = this.view().nativeElement;
    // Not before the first move, or the drawing would never get the clicks.
    view.setPointerCapture(pointerId);
    view.scrollLeft -= clientX - this.held.x;
    view.scrollTop -= clientY - this.held.y;
    this.held = { x: clientX, y: clientY, pointerId };
  }

  protected release(): void {
    this.held = undefined;
  }

  /** Where a point of the window is on the drawing, from 0 to 1. */
  protected toPart({ x, y }: Point): Point {
    const { left, top, width, height } = this.sheet().nativeElement.getBoundingClientRect();
    return { x: (x - left) / width, y: (y - top) / height };
  }

  /** Moves a part of the drawing to a point of the window. */
  private scrollTo(part: Point, point: Point): void {
    const { left, top, width, height } = this.sheet().nativeElement.getBoundingClientRect();
    const view = this.view().nativeElement;
    view.scrollLeft += left + part.x * width - point.x;
    view.scrollTop += top + part.y * height - point.y;
  }

  protected findMiddle(): Point {
    const { left, top, width, height } = this.view().nativeElement.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
  }
}
