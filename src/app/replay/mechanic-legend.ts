import { Component, computed, input } from '@angular/core';
import type { Circle } from '../mechanics/mechanic';
import type { Box } from '../room/room-box';
import { NO_SPELL } from '../spell-icon/no-spell';
import { drawArea } from './draw-area';
import { MechanicMarks } from './mechanic-marks';
import {
  type AreaMark,
  HELP_COLOR,
  type MechanicSign,
  type ShownMechanics,
} from './mechanic-replay';
import { ROLE_COLORS } from './replay';
import { UnitSign } from './unit-sign';

/** What each example shows, in yards. The player is in the middle. */
const BOX: Box = { x: -5, y: -5, width: 10, height: 10 };

/** In the drawing, each spell has the color of its school, unless it helps. */
const MARK = { id: '', color: 'var(--text-muted)', now: { x: 0, y: 0, isGuess: false } };
const CIRCLE: Circle = { kind: 'circle', radius: 4.5 };
const AREA: AreaMark = {
  ...MARK,
  shape: drawArea(CIRCLE),
  transform: '',
  isActive: true,
  isHelpful: false,
};
const HELPFUL_AREA: AreaMark = {
  ...AREA,
  color: HELP_COLOR,
  shape: drawArea({ ...CIRCLE, isHelpful: true }),
  isHelpful: true,
};
const NOTHING: ShownMechanics = { areas: [], links: [], carried: [], hits: [] };

const EXAMPLES: readonly {
  sign: MechanicSign;
  name: string;
  hasPlayer: boolean;
  shown: ShownMechanics;
}[] = [
  {
    sign: 'area',
    name: 'Hurts whoever stands in it',
    hasPlayer: false,
    shown: { ...NOTHING, areas: [AREA] },
  },
  {
    sign: 'comingArea',
    name: 'Will hurt in a moment',
    hasPlayer: false,
    shown: { ...NOTHING, areas: [{ ...AREA, isActive: false }] },
  },
  {
    sign: 'helpfulArea',
    name: 'Helps whoever stands in it',
    hasPlayer: false,
    shown: { ...NOTHING, areas: [HELPFUL_AREA] },
  },
  {
    sign: 'carried',
    name: 'Carries something',
    hasPlayer: true,
    shown: {
      ...NOTHING,
      carried: [{ ...MARK, player: '', spellId: NO_SPELL, stacks: 1, position: 0 }],
    },
  },
  {
    sign: 'link',
    name: 'Linked to an enemy',
    hasPlayer: true,
    shown: { ...NOTHING, links: [{ ...MARK, start: { x: 4.5, y: 4.5, isGuess: false } }] },
  },
  {
    sign: 'hit',
    name: 'Is hit',
    hasPlayer: true,
    shown: { ...NOTHING, hits: [MARK] },
  },
];

/** Explains the signs that the replay has for the mechanics of a boss. */
@Component({
  selector: 'app-mechanic-legend',
  imports: [MechanicMarks, UnitSign],
  template: `
    <ul>
      @for (example of examples(); track example.sign) {
        <li>
          <span [class]="['example', example.sign]">
            <app-mechanic-marks [box]="box" [shown]="example.shown" />
            @if (example.hasPlayer) {
              <app-unit-sign [color]="playerColor" />
            }
          </span>
          {{ example.name }}
        </li>
      }
    </ul>
  `,
  styles: `
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1.5rem;
      margin: 0.25rem 0;
      padding: 0;
      font-size: 0.875rem;
      list-style: none;
    }
    li {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }
    .example {
      display: grid;
      position: relative;
      flex: none;
      place-items: center;
      width: 1.75rem;
      height: 1.75rem;
    }
    /* The icon next to the ring needs some room. */
    .carried {
      translate: -0.25rem 0.25rem;
    }
    /* As large as the sign that MechanicMarks expects here. */
    app-unit-sign {
      width: 0.625rem;
      height: 0.625rem;
    }
  `,
})
export class MechanicLegend {
  /** The signs that this fight has. */
  readonly signs = input.required<ReadonlySet<MechanicSign>>();

  protected readonly box = BOX;
  protected readonly playerColor = ROLE_COLORS.player;
  protected readonly examples = computed(() =>
    EXAMPLES.filter(({ sign }) => this.signs().has(sign)),
  );
}
