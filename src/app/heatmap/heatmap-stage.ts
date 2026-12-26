import { Component, computed, type ElementRef, inject, input, viewChild } from '@angular/core';
import type { Fight } from '../combat-log/fight';
import { findTracks } from '../combat-log/find-tracks';
import { namePlayer, sortNamed } from '../fight/name-player';
import { PageAddress } from '../fight/page-address';
import { PlayerPicker } from '../fight/player-picker';
import { formatTime, isWholeFight, limitsOf, measureFight, readRange } from '../fight/time-range';
import type { Room } from '../room/room';
import { findBox } from '../room/room-box';
import { RoomPlan } from '../room/room-plan';
import { drawHeat, SHARES } from './draw-heat';
import { findPlaces } from './find-places';
import { HeatAreas } from './heat-areas';

/** With more players, their names would be too long for a sentence. */
const MAX_NAMES = 3;

/** Shows in which parts of the room the raid was for most of the time, or some of its players. */
@Component({
  selector: 'app-heatmap-stage',
  imports: [HeatAreas, PlayerPicker, RoomPlan],
  providers: [PageAddress],
  template: `
    <div class="filters">
      <app-player-picker
        label="Players"
        nobody="Whole raid"
        clearLabel="Show the whole raid"
        [players]="options()"
        [selected]="selected()"
        (chosen)="choose($event)"
      />
      @if (!isWhole()) {
        <span class="range">
          {{ formatTime(range().from) }} to {{ formatTime(range().to) }}
          <button type="button" (click)="showWholeFight()">Show whole fight</button>
        </span>
      }
    </div>
    <div #region class="stage" role="region" tabindex="-1" aria-label="Heatmap">
      <p role="status">{{ nothing() }}</p>
      @if (heat(); as heat) {
        <app-room-plan [room]="room()" [name]="fight().name">
          <app-heat-areas marks [room]="room()" [areas]="heat.areas" [label]="label()" />
          <div class="legend">
            <span id="heat-legend">Time spent in the area</span>
            <ul aria-labelledby="heat-legend">
              @for (share of shares; track share) {
                <li>
                  <span class="key" [style.background]="'var(--heat-' + share + ')'"></span>
                  {{ share }}%
                </li>
              }
            </ul>
          </div>
        </app-room-plan>
        <p class="note">
          Each color, together with those inside it, covers the smallest area where
          {{ who() }} spent that part of the time. It leaves out the dead, and the moments when the
          log does not tell for certain where somebody was.
        </p>
      }
    </div>
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 1.5rem;
      align-items: end;
      margin-bottom: 1.5rem;
    }
    .range {
      display: flex;
      flex-wrap: wrap;
      gap: 0 0.75rem;
      align-items: center;
      color: var(--text-muted);
      font-variant-numeric: tabular-nums;
    }
    .stage {
      padding: 1rem 1.25rem;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
    }
    p {
      margin: 0;
    }
    .legend,
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1.5rem;
      font-size: 0.875rem;
    }
    .legend {
      margin-block: 0.25rem;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      gap: 0.5rem;
      align-items: center;
    }
    .key {
      flex: none;
      box-sizing: border-box;
      width: 1.75rem;
      height: 0.875rem;
      border: 1px solid var(--text-muted);
      opacity: 0.85;
      /* The high contrast mode of Windows would remove the color. */
      forced-color-adjust: none;
    }
    .note {
      max-width: 44rem;
      margin-top: 0.75rem;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
  `,
})
export class HeatmapStage {
  private readonly address = inject(PageAddress);
  private readonly region = viewChild.required<ElementRef<HTMLElement>>('region');

  readonly fight = input.required<Fight>();
  readonly room = input.required<Room>();

  protected readonly formatTime = formatTime;
  /** The time in the smallest area comes first, because its color is the strongest one. */
  protected readonly shares = [...SHARES].reverse();

  protected readonly options = computed(() => sortNamed(this.fight().players));
  /** The players that the visitor chose. The address has them in the place of the one of the other views. */
  private readonly players = computed(() => {
    const guids = this.address.choices().get('player')?.split(',') ?? [];
    return this.options().filter(({ guid }) => guids.includes(guid));
  });
  protected readonly selected = computed(() => this.players().map(({ guid }) => guid));

  private readonly duration = computed(() => measureFight(this.fight()));
  protected readonly range = computed(() => {
    const choices = this.address.choices();
    return readRange(choices.get('from'), choices.get('to'), this.duration());
  });
  protected readonly isWhole = computed(() => isWholeFight(this.range(), this.duration()));

  private readonly raid = computed(() =>
    findTracks(this.fight()).filter(({ role }) => role === 'player'),
  );
  protected readonly heat = computed(() => {
    const guids = this.selected();
    const tracks = this.raid().filter(({ guid }) => guids.length === 0 || guids.includes(guid));
    const places = findPlaces(tracks, limitsOf(this.range(), this.duration()));
    return drawHeat(places, findBox(this.room()));
  });

  /** Such as `the raid`, `Ilvara Dawnwhisper` or `5 players`. */
  protected readonly who = computed(() => {
    const names = this.players().map(({ name }) => namePlayer(name));
    if (names.length === 0) {
      return 'the raid';
    }
    return names.length > MAX_NAMES
      ? `${names.length.toString()} players`
      : new Intl.ListFormat('en').format(names);
  });
  protected readonly label = computed(
    () =>
      `Heatmap of ${this.who()}, with the most time in the ${this.heat()?.peak ?? ''} of the room`,
  );
  /** Tells why there is no heatmap. */
  protected readonly nothing = computed(() => {
    const part = this.isWhole() ? 'try' : 'part of the fight';
    return this.heat() ? '' : `The log does not tell where ${this.who()} was in this ${part}.`;
  });

  /**
   * Shows only these players, or the whole raid if there is none. A single one stays chosen in the other
   * views, which ignore several. Forgets how these were grouped, because a table by player would only have a
   * single row now.
   */
  protected choose(guids: readonly string[]): void {
    this.address.change({ player: guids.join(',') || null, by: null }, { replaceUrl: true });
  }

  protected showWholeFight(): void {
    this.address.change({ from: null, to: null }, { replaceUrl: true });
    // The button that has the focus disappears.
    this.region().nativeElement.focus({ preventScroll: true });
  }
}
