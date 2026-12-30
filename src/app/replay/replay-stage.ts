import { Component, computed, effect, inject, input, signal } from '@angular/core';
import type { CastMoment } from '../combat-log/cast-track';
import type { Fight } from '../combat-log/fight';
import type { ResourceKind } from '../combat-log/track';
import { isPlayer } from '../combat-log/unit';
import { PageAddress } from '../fight/page-address';
import { measureFight, readRange } from '../fight/time-range';
import { findOccurrences } from '../mechanics/find-occurrences';
import { findPhases } from '../mechanics/find-phases';
import { KNOWN_BOSSES } from '../mechanics/known-bosses';
import type { Room } from '../room/room';
import { findBox, placeIn } from '../room/room-box';
import { RoomPlan } from '../room/room-plan';
import { CastBar } from './cast-bar';
import { JournalList } from './journal-list';
import { MarkerSign } from './marker-sign';
import { MechanicLegend } from './mechanic-legend';
import { MechanicMarks } from './mechanic-marks';
import { MechanicReplay } from './mechanic-replay';
import { OutputList } from './output-list';
import { RaidList } from './raid-list';
import { isChoosable, Replay, ROLE_COLORS } from './replay';
import { ReplayClock } from './replay-clock';
import { ReplayControls } from './replay-controls';
import { ReplayLayout } from './replay-layout';
import { UnitBars } from './unit-bars';
import { UnitButton } from './unit-button';
import { UnitMarks } from './unit-marks';
import { UnitSign } from './unit-sign';

/** In milliseconds. Browsers refuse to change the address of a page too often. */
const SAVE_DELAY = 300;

const RESOURCES: readonly { kind: ResourceKind; name: string; color: string }[] = [
  { kind: 'mana', name: 'Mana', color: 'var(--mana)' },
  { kind: 'rage', name: 'Rage', color: 'var(--rage)' },
  { kind: 'focus', name: 'Focus', color: 'var(--focus)' },
  { kind: 'energy', name: 'Energy', color: 'var(--energy)' },
];

/** Plays a fight again: where everybody was in the room, how healthy they were, and who died. */
@Component({
  selector: 'app-replay-stage',
  imports: [
    CastBar,
    JournalList,
    MarkerSign,
    MechanicLegend,
    MechanicMarks,
    OutputList,
    RaidList,
    ReplayControls,
    RoomPlan,
    UnitBars,
    UnitButton,
    UnitMarks,
    UnitSign,
  ],
  providers: [PageAddress],
  host: {
    '[class.big]': 'players().length > 10',
    '[class.minimized]': 'layout.hasOnlyHeadings()',
    '[class.journal]': '!layout.isJournalMinimized()',
    '[style.--ratio]': 'box().width / box().height',
  },
  template: `
    <div class="stage">
      <ul class="bosses">
        @for (boss of bosses(); track boss.id) {
          <li>
            @if (isChoosable(boss)) {
              <app-unit-button
                [unit]="boss"
                [isChosen]="boss.id === chosen()"
                (clicked)="choose($event)"
              />
            } @else {
              <app-unit-bars [unit]="boss" />
            }
          </li>
        }
      </ul>
      <app-room-plan [room]="room()" [name]="fight().name">
        @if (shownMechanics(); as shown) {
          <app-mechanic-marks marks [box]="box()" [shown]="shown" [chosen]="chosen()" />
        }
        <app-unit-marks
          marks
          [box]="box()"
          [units]="units()"
          [markers]="markers()"
          [chosen]="chosen()"
          [hasAllNames]="hasAllNames()"
          (clicked)="choose($event)"
        />
        <app-replay-controls
          [clock]="clock"
          [deaths]="replay().deaths"
          [phases]="phases()"
          [(hasAllNames)]="hasAllNames"
          [canHaveMechanics]="mechanics() !== undefined"
          [(hasMechanics)]="hasMechanics"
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
          <li>
            <span aria-hidden="true" class="arrow">→</span>
            Target of the cast
          </li>
          @for (resource of resources(); track resource.kind) {
            <li>
              <span class="resource" [style.background]="resource.color"></span>
              {{ resource.name }}
            </li>
          }
        </ul>
        @if (hasMechanics() && mechanics(); as mechanics) {
          <app-mechanic-legend [signs]="mechanics.signs" />
        }
      </app-room-plan>
    </div>
    <div class="panels">
      <app-raid-list
        [players]="players()"
        [chosen]="chosen()"
        [(isMinimized)]="layout.isRaidMinimized"
        (clicked)="choose($event)"
      />
      <app-journal-list
        [fight]="fight()"
        [boss]="knownBoss()"
        [occurrences]="occurrences()"
        [phases]="phases()"
        [clock]="clock"
        [(isMinimized)]="layout.isJournalMinimized"
      />
    </div>
    @if (chosenUnit(); as unit) {
      <app-output-list [fight]="fight()" [unit]="unit" [time]="clock.time()" />
    }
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
    .bosses app-unit-bars {
      padding-block: 0.125rem;
      line-height: 1.375;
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
    .arrow {
      font-weight: 700;
    }
    .resource {
      flex: none;
      width: 2rem;
      height: 0.1875rem;
      border-radius: 0.125rem;
      /* The high contrast mode of Windows would remove the color. */
      forced-color-adjust: none;
    }
    .guess {
      opacity: 0.5;
    }
    /* The drawing gets the place of the panels. */
    :host(.minimized) {
      --room-height: 80vh;
    }
    .panels {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    /* Below the drawing, the raid and the journal are next to each other if there is enough width for both. */
    @media (width < 64rem) {
      .panels {
        flex-flow: row wrap;
      }
      .panels > * {
        flex: 1 1 20rem;
        min-width: 0;
      }
      /* A large raid needs all of the width for its two columns. */
      :host(.big) app-raid-list,
      .panels > .minimized {
        flex-basis: 100%;
      }
    }
    /*
     * The panels get the width that the drawing cannot use, because the drawing is never higher than the
     * screen: see RoomPlan. The controls and the bosses need some width too, whatever the room is.
     */
    @media (min-width: 64rem) {
      :host {
        --stage: max(47rem, var(--ratio) * min(38rem, 80vh) + 2.75rem);
        grid-template-columns: minmax(0, 1fr) clamp(20rem, 100% - var(--stage) - 1rem, 44rem);
        /* The last row gets the height that the drawing needs on top of the panels. */
        grid-template-rows: auto 1fr;
        align-items: start;
      }
      .stage {
        grid-row: span 2;
      }
      /*
       * With two columns, the screen still has everybody next to the drawing. Their names need the width
       * more than the controls do.
       */
      :host(.big) {
        --stage: max(42rem, var(--ratio) * min(38rem, 80vh) + 2.75rem);
        grid-template-columns: minmax(0, 1fr) clamp(28rem, 100% - var(--stage) - 1rem, 44rem);
      }
      /*
       * The journal can be long. It has the height that the raid leaves of the one of the drawing, and scrolls.
       * It only gets higher than that if the texts above its lines need it.
       */
      :host(.journal) {
        grid-template-rows: 1fr auto;
      }
      :host(.journal) .panels {
        align-self: stretch;
      }
      :host(.journal) .panels:last-child {
        grid-row: span 2;
      }
      :host(.journal) app-journal-list {
        box-sizing: border-box;
        flex: 1 0 20rem;
      }
      /* Only narrow strips are left of the panels, whose text goes from the top to the bottom. */
      :host(.minimized) {
        grid-template-columns: minmax(0, 1fr) auto;
      }
      /* Not on each strip, because Safari would then make them hundreds of pixels wide. */
      :host(.minimized) .panels {
        flex-direction: row;
        writing-mode: vertical-rl;
      }
      :host(.minimized) .panels > * {
        padding: 1rem 0.5rem;
      }
      /* There is no room below them, but below the drawing there is. */
      :host(.minimized) .stage {
        grid-row: auto;
      }
    }
  `,
})
export class ReplayStage {
  private readonly address = inject(PageAddress);
  protected readonly layout = inject(ReplayLayout);

  readonly fight = input.required<Fight>();
  readonly room = input.required<Room>();

  protected readonly colors = ROLE_COLORS;
  protected readonly isChoosable = isChoosable;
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
  protected readonly resources = computed(() =>
    RESOURCES.filter(({ kind }) => this.replay().resources.has(kind)),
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

  /**
   * The ID of the player or the boss that the visitor chose. Only the replay knows the boss of the address,
   * so if there is a player too, another analysis has added it later.
   */
  protected readonly chosen = computed(() => {
    const choices = this.address.choices();
    return choices.get('player') ?? choices.get('boss') ?? undefined;
  });
  protected readonly chosenUnit = computed(() =>
    this.units().find((unit) => unit.id === this.chosen() && isChoosable(unit)),
  );
  protected readonly hasAllNames = signal(false);

  /** Missing if the site does not know the boss. */
  protected readonly knownBoss = computed(() => KNOWN_BOSSES.get(this.fight().encounterId));
  protected readonly phases = computed(() => findPhases(this.fight(), this.knownBoss()));
  /** Each time that a mechanic happened. There is none if the site does not know the boss. */
  protected readonly occurrences = computed(() => {
    const boss = this.knownBoss();
    return boss ? findOccurrences(this.fight(), boss) : [];
  });

  /** Missing if the drawing never has anything to show of them, such as for a boss that the site does not know. */
  protected readonly mechanics = computed(() => {
    const boss = this.knownBoss();
    if (!boss) {
      return undefined;
    }
    const mechanics = new MechanicReplay(this.fight(), boss, this.occurrences(), this.replay());
    return mechanics.signs.size > 0 ? mechanics : undefined;
  });
  protected readonly hasMechanics = signal(true);
  protected readonly shownMechanics = computed(() =>
    this.hasMechanics() ? this.mechanics()?.marksAt(this.clock.time()) : undefined,
  );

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
   * Chooses a player or a boss, or nobody if it was already this one. The back button does not undo that, but
   * leaves the replay. Forgets how the other analyses were grouped, because a table by player would only have
   * a single row now.
   */
  protected choose(id: string): void {
    const chosen = id === this.chosen() ? null : id;
    const choices = isPlayer(id) ? { player: chosen, boss: null } : { player: null, boss: chosen };
    this.address.change({ ...choices, by: null }, { replaceUrl: true });
  }

  private save(time: number): void {
    if (time !== this.savedTime()) {
      this.address.change({ at: time / 1000 }, { replaceUrl: true });
    }
  }
}
