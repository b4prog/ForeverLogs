import { Component, computed, ElementRef, inject, input, output, signal } from '@angular/core';
import type { GroundMarker } from '../combat-log/find-markers';
import { type Box, placeIn } from '../room/room-box';
import { CastBar } from './cast-bar';
import { MarkerSign } from './marker-sign';
import { isChoosable, type ReplayUnit } from './replay';
import { UnitSign } from './unit-sign';

/** In pixels. A pointer reaches a unit from this far away, because it is small and does not stand still. */
const REACH = 20;

/** In pixels. If the pointer moves by more while it is down, the visitor drags the drawing. */
const CLICK = 5;

/** The signs of the lower layers are behind the others. The dead are behind everybody. */
const LAYERS: Readonly<Record<ReplayUnit['role'] | 'dead' | 'chosen', number>> = {
  dead: 0,
  boss: 1,
  friend: 1,
  add: 2,
  player: 3,
  chosen: 4,
};

/** Shows where everybody is, on top of the drawing of a room. */
@Component({
  selector: 'app-unit-marks',
  imports: [CastBar, MarkerSign, UnitSign],
  // The health bars tell the rest of it as text, and also let the keyboard choose a unit.
  host: {
    'aria-hidden': 'true',
    '[class.link]': 'isLink()',
    '(pointerdown)': 'press($event)',
    '(pointermove)': 'point($event)',
    '(pointerleave)': 'leave($event)',
    '(click)': 'choose($event)',
  },
  template: `
    @for (mark of markerMarks(); track mark.marker) {
      <app-marker-sign
        class="sign marker"
        [marker]="mark.marker"
        [style.--left]="mark.left"
        [style.--top]="mark.top"
      />
    }
    @for (mark of unitMarks(); track mark.id) {
      <app-unit-sign
        class="sign"
        [class]="mark.role"
        [class.dead]="mark.isDead"
        [class.chosen]="mark.id === chosen()"
        [class.guess]="mark.isGuess"
        [color]="mark.color"
        [isCreature]="mark.role !== 'player'"
        [health]="mark.health"
        [isDead]="mark.isDead"
        [facing]="mark.facing"
        [style.--left]="mark.left"
        [style.--top]="mark.top"
      />
    }
    @for (mark of namedMarks(); track mark.id) {
      <span
        [class]="mark.role"
        [class.dead]="mark.isDead"
        [class.first]="mark.isFirst"
        [style.--left]="mark.left"
        [style.--top]="mark.top"
        >{{ mark.name }}</span
      >
    }
    @for (mark of castMarks(); track mark.id) {
      <app-cast-bar
        [class]="mark.role"
        [class.first]="mark.isFirst"
        [cast]="mark.cast"
        [style.--left]="mark.left"
        [style.--top]="mark.top"
      />
    }
  `,
  styles: `
    /* The places are in percent of the drawing. */
    :host {
      position: absolute;
      inset: 0;
      container-type: size;
      cursor: var(--cursor, crosshair);
      user-select: none;
    }
    :host(.link) {
      cursor: pointer;
    }
    .sign,
    span,
    app-cast-bar {
      position: absolute;
      top: 0;
      left: 0;
    }
    .sign {
      width: var(--size);
      height: var(--size);
      border-radius: 50%;
      translate: calc(var(--left) * 1cqw - 50%) calc(var(--top) * 1cqh - 50%);
    }
    .player {
      --size: clamp(0.625rem, 1.9cqw, 1rem);
    }
    .add {
      --size: clamp(0.75rem, 2.2cqw, 1.125rem);
    }
    .boss,
    .friend {
      --size: clamp(1.25rem, 3.8cqw, 2rem);
    }
    .dead {
      --size: clamp(0.75rem, 2.2cqw, 1.125rem);
    }
    .marker {
      --size: clamp(1rem, 2.8cqw, 1.5rem);
    }
    .guess {
      opacity: 0.5;
    }
    .chosen {
      outline: 3px solid var(--link);
      outline-offset: 2px;
    }
    /* Also above the names. A boss is so large that it would hide the players around it. */
    .player.chosen {
      z-index: 1;
    }
    /*
     * The name is under the sign, and the spell under the name. Next to the edge of the drawing, they move
     * to the inside. They only have an outline, because a background would hide the units that stand there.
     */
    span,
    app-cast-bar {
      text-shadow:
        1px 1px var(--surface),
        1px -1px var(--surface),
        -1px 1px var(--surface),
        -1px -1px var(--surface),
        0 0 0.25rem var(--surface);
      translate: calc(var(--left) * (1cqw - 1%))
        calc(var(--top) * 1cqh + 0.5 * var(--size) + 0.25rem);
    }
    span {
      padding-inline: 0.25rem;
      border-radius: 0.25rem;
      font-size: 0.75rem;
      line-height: 1.25;
      white-space: nowrap;
    }
    app-cast-bar {
      margin-top: 1rem;
    }
    .first {
      z-index: 1;
      background: var(--surface);
    }
    span.first {
      font-weight: 700;
    }
  `,
})
export class UnitMarks {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** What the drawing shows. */
  readonly box = input.required<Box>();
  readonly units = input.required<readonly ReplayUnit[]>();
  /** The raid markers that are on the ground now. */
  readonly markers = input.required<readonly GroundMarker[]>();
  /** The ID of a player or a boss. */
  readonly chosen = input<string>();
  /** Whether everybody has a name, and not only the most important ones. */
  readonly hasAllNames = input(false);

  /** The visitor clicked on the player or the boss with this ID. */
  readonly clicked = output<string>();

  protected readonly markerMarks = computed(() =>
    this.markers().flatMap(({ marker, ...point }) => {
      const place = placeIn(this.box(), point);
      return place ? { marker, ...place } : [];
    }),
  );
  /**
   * From the bottom to the top. An add disappears as soon as it is dead. The others stay where they died.
   */
  protected readonly unitMarks = computed(() =>
    this.units()
      .flatMap(({ now, ...unit }) => {
        const place = now && placeIn(this.box(), now);
        const isGone = unit.isDead && unit.role === 'add';
        return place && !isGone ? { ...unit, name: shortenName(unit), ...now, ...place } : [];
      })
      .sort((mark, other) => this.layerOf(mark) - this.layerOf(other)),
  );
  /** Without the names of dead bosses, because the raid often goes on to fight on top of them. */
  protected readonly namedMarks = computed(() => {
    const first = [this.chosen(), this.pointed()?.id];
    return this.unitMarks()
      .map((mark) => ({ ...mark, isFirst: first.includes(mark.id) }))
      .filter((mark) => mark.isFirst || this.hasAllNames() || (isMain(mark) && !mark.isDead));
  });
  /** Not the spells of everybody, because these would hide most of the names. */
  protected readonly castMarks = computed(() =>
    this.namedMarks().filter((mark) => mark.cast && (mark.isFirst || isMain(mark))),
  );

  /** Where the pointer went down. */
  private pressed?: Pick<PointerEvent, 'clientX' | 'clientY'>;
  /** Where the pointer is on the drawing, whose size is in pixels. */
  private readonly pointer = signal<{ x: number; y: number; size: DOMRect } | undefined>(undefined);
  /**
   * The unit that is the nearest to the pointer. It changes when the units move. If several are at the same
   * place, it is the one on top, because the visitor does not see the others.
   */
  protected readonly pointed = computed(() => {
    const pointer = this.pointer();
    if (!pointer) {
      return undefined;
    }
    const { x, y, size } = pointer;
    return this.unitMarks()
      .map((mark) => ({
        ...mark,
        distance: Math.hypot(
          (mark.left / 100) * size.width - x,
          (mark.top / 100) * size.height - y,
        ),
      }))
      .filter(({ distance }) => distance <= REACH)
      .reverse()
      .sort((mark, other) => mark.distance - other.distance)[0];
  });

  protected readonly isLink = computed(() => {
    const unit = this.pointed();
    return unit !== undefined && isChoosable(unit);
  });

  protected press(event: PointerEvent): void {
    this.pressed = event;
    this.point(event);
  }

  protected point({ clientX, clientY }: PointerEvent): void {
    const size = this.element.getBoundingClientRect();
    this.pointer.set({ x: clientX - size.left, y: clientY - size.top, size });
  }

  /** A finger leaves as soon as it goes up. The name that it asked for stays, to have time to read it. */
  protected leave({ pointerType }: PointerEvent): void {
    if (pointerType !== 'touch') {
      this.pointer.set(undefined);
    }
  }

  protected choose({ clientX, clientY }: MouseEvent): void {
    const { clientX: x, clientY: y } = this.pressed ?? { clientX, clientY };
    const isDrag = Math.hypot(clientX - x, clientY - y) > CLICK;
    const unit = this.pointed();
    if (!isDrag && unit && isChoosable(unit)) {
      this.clicked.emit(unit.id);
    }
  }

  /** A chosen boss stays behind the players, who often stand on top of it. */
  private layerOf({ id, role, isDead }: Pick<ReplayUnit, 'id' | 'role' | 'isDead'>): number {
    if (id === this.chosen() && role === 'player') {
      return LAYERS.chosen;
    }
    return LAYERS[isDead ? 'dead' : role];
  }
}

/** Whether a unit is one of the few that a fight is about. */
function isMain({ role }: Pick<ReplayUnit, 'role'>): boolean {
  return role === 'boss' || role === 'friend';
}

/** There is no room for the surname of a player. The list of the raid has it. */
function shortenName({ role, name }: ReplayUnit): string {
  return role === 'player' ? (name.split(' ')[0] ?? '') : name;
}
