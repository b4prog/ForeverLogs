import { Component, computed, effect, inject, input, signal } from '@angular/core';
import type { CastMoment } from '../combat-log/cast-track';
import type { Fight } from '../combat-log/fight';
import { PageAddress } from '../fight/page-address';
import { measureFight, readRange } from '../fight/time-range';
import type { Room } from '../room/room';
import { findBox, placeIn } from '../room/room-box';
import { RoomPlan } from '../room/room-plan';
import { CastBar } from './cast-bar';
import { HealthBar } from './health-bar';
import { MarkerSign } from './marker-sign';
import { RaidList } from './raid-list';
import { Replay, ROLE_COLORS } from './replay';
import { ReplayClock } from './replay-clock';
import { ReplayControls } from './replay-controls';
import { UnitMarks } from './unit-marks';
import { UnitSign } from './unit-sign';

/** In milliseconds. Browsers refuse to change the address of a page too often. */
const SAVE_DELAY = 300;

/** Plays a fight again: where everybody was in the room, how healthy they were, and who died. */
@Component({
  selector: 'app-replay-stage',
  imports: [
    CastBar,
    HealthBar,
    MarkerSign,
    RaidList,
    ReplayControls,
    RoomPlan,
    UnitMarks,
    UnitSign,
  ],
  providers: [PageAddress],
  host: { '[class.big]': 'players().length > 10' },
  template: `
    <div class="stage">
      <ul class="bosses">
        @for (boss of bosses(); track boss.id) {
          <li>
            <app-health-bar [unit]="boss" />
            <app-cast-bar [cast]="boss.cast" />
          </li>
        }
      </ul>
      <app-room-plan [room]="room()" [name]="fight().name">
        <app-unit-marks
          marks
          [box]="box()"
          [units]="units()"
          [markers]="markers()"
          [chosen]="player()"
          [hasAllNames]="hasAllNames()"
          (clicked)="choose($event)"
        />
        <app-replay-controls
          [clock]="clock"
          [deaths]="replay().deaths"
          [(hasAllNames)]="hasAllNames"
        />
        <ul class="signs">
          <li>
            <app-unit-sign [color]="colors.player" [health]="0.6" />
            Player, emptier with less health
          </li>
          <li>
            <app-unit-sign [color]="colors.add" [isCreature]="true" />
            Enemy, with its tip at the front
          </li>
          @if (hasFriend()) {
            <li>
              <app-unit-sign [color]="colors.friend" [isCreature]="true" />
              Friend
            </li>
          }
          <li>
            <app-unit-sign [color]="colors.player" [isDead]="true" />
            Dead
          </li>
          @if (hasMarker()) {
            <li>
              <app-marker-sign [marker]="0" />
              Raid marker
            </li>
          }
          <li>
            <app-unit-sign class="guess" [color]="colors.player" />
            Place not certain
          </li>
          <li>
            <app-cast-bar aria-hidden="true" [cast]="castExample" />
            Cast, full when it is done
          </li>
        </ul>
      </app-room-plan>
    </div>
    <app-raid-list [players]="players()" [chosen]="player()" (clicked)="choose($event)" />
  `,
  styles: `
    /* Without the 0, a boss with a long spell would make the page wider than a small screen. */
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
    }
    .stage {
      padding: 1rem 1.25rem;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .bosses {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
      gap: 0.5rem 1.5rem;
      --height: 0.5rem;
    }
    /* Always in sight next to the drawing, unless the screen is too small for both. */
    @media (min-width: 40rem) and (min-height: 30rem) {
      app-replay-controls {
        position: sticky;
        bottom: 0;
        z-index: 2;
      }
    }
    .signs {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1.5rem;
      margin-block: 0.25rem;
      font-size: 0.875rem;
    }
    .signs li {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }
    app-unit-sign,
    app-marker-sign {
      flex: none;
      width: 1rem;
      height: 1rem;
    }
    .signs app-cast-bar {
      flex: none;
      box-sizing: border-box;
      width: 2rem;
    }
    .guess {
      opacity: 0.5;
    }
    @media (min-width: 64rem) {
      :host {
        grid-template-columns: minmax(0, 1fr) 16rem;
        align-items: start;
      }
      /*
       * With two columns, the screen still has everybody next to the drawing. Their place comes from the
       * margin of the page, as far as it has enough.
       */
      :host(.big) {
        grid-template-columns: minmax(0, 1fr) clamp(26rem, 36vw, 30.25rem);
        margin-inline: calc(-1 * clamp(0rem, 50vw - 36rem, 7.125rem));
      }
    }
  `,
})
export class ReplayStage {
  private readonly address = inject(PageAddress);

  readonly fight = input.required<Fight>();
  readonly room = input.required<Room>();

  protected readonly colors = ROLE_COLORS;
  /** Has no name, because it is only for the legend. */
  protected readonly castExample: CastMoment = {
    state: 'casting',
    spells: [],
    age: 0,
    progress: 0.6,
  };
  protected readonly box = computed(() => findBox(this.room()));
  protected readonly replay = computed(() => new Replay(this.fight()));

  /** Where the visitor left the replay, or else the start of the part of the fight that they chose. */
  private readonly savedTime = computed(() => {
    const choices = this.address.choices();
    const time = Math.round(1000 * Number(choices.get('at') ?? NaN));
    const { from } = readRange(choices.get('from'), choices.get('to'), measureFight(this.fight()));
    return time >= 0 && time <= this.replay().duration ? time : 1000 * from;
  });
  protected readonly clock = new ReplayClock(
    computed(() => this.replay().duration),
    this.savedTime,
  );

  protected readonly units = computed(() => this.replay().unitsAt(this.clock.time()));
  protected readonly players = computed(() => this.units().filter(({ role }) => role === 'player'));
  /** With the creatures that the raid has to heal. */
  protected readonly bosses = computed(() =>
    this.units().filter(({ role }) => role === 'boss' || role === 'friend'),
  );
  protected readonly hasFriend = computed(() =>
    this.bosses().some(({ role }) => role === 'friend'),
  );

  /** Without those that are still in other rooms. */
  private readonly roomMarkers = computed(() =>
    this.replay().markers.filter((marker) => placeIn(this.box(), marker)),
  );
  protected readonly hasMarker = computed(() => this.roomMarkers().length > 0);
  protected readonly markers = computed(() => {
    const time = this.clock.time();
    return this.roomMarkers().filter(({ from, to }) => from <= time && time < to);
  });

  /** The ID of the player that the visitor chose. */
  protected readonly player = computed(() => this.address.choices().get('player') ?? undefined);
  protected readonly hasAllNames = signal(false);

  constructor() {
    // Each new time starts the delay again. While the replay plays, there would be too many of them.
    effect((onCleanup) => {
      if (this.clock.isPlaying()) {
        return;
      }
      const time = Math.round(this.clock.time());
      const timer = setTimeout(() => {
        this.save(time);
      }, SAVE_DELAY);
      onCleanup(() => {
        clearTimeout(timer);
      });
    });
  }

  /**
   * Chooses a player, or nobody if it was already this one. The back button does not undo that, but leaves
   * the replay. Forgets how the other analyses were grouped, because a table by player would only have a
   * single row now.
   */
  protected choose(id: string): void {
    const player = id === this.player() ? null : id;
    this.address.change({ player, by: null }, { replaceUrl: true });
  }

  private save(time: number): void {
    if (time !== this.savedTime()) {
      this.address.change({ at: time / 1000 }, { replaceUrl: true });
    }
  }
}
