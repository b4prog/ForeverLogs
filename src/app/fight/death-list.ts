import { Component, computed, type ElementRef, inject, input, viewChild } from '@angular/core';
import { ClassIcon } from '../class-icon/class-icon';
import type { Fight } from '../combat-log/fight';
import { type Death, findDeaths } from '../combat-log/find-deaths';
import { FilterSelect } from '../shared/filter-select';
import { SpellIcon } from '../spell-icon/spell-icon';
import { linkToDeath } from '../survival-view/link-to-death';
import { DeathRecap } from './death-recap';
import { describeBlow, nameCause, spellOf } from './describe-change';
import { nameGroup } from './group-hits';
import { classColor, listPlayers } from './name-player';
import { PageAddress } from './page-address';
import { formatTime, isInRange, isWholeFight, measureFight, readRange } from './time-range';

/** Lists who died in a fight, when and of what. Each death opens to show what led to it. */
@Component({
  selector: 'app-death-list',
  imports: [ClassIcon, DeathRecap, FilterSelect, SpellIcon],
  providers: [PageAddress],
  template: `
    <h2 class="visually-hidden">Deaths</h2>
    @if (allDeaths().length > 0) {
      <div class="filters">
        <app-filter-select
          label="Player"
          usual="All players"
          [options]="options()"
          [selected]="player()?.id"
          (chosen)="choosePlayer($event)"
        />
        @if (!isWhole()) {
          <span class="range">
            {{ formatTime(range().from) }} to {{ formatTime(range().to) }}
            <button type="button" (click)="showWholeFight()">Show whole fight</button>
          </span>
        }
      </div>
    }
    <div #region role="region" tabindex="-1" aria-label="Deaths">
      <p role="status">{{ nothing() }}</p>
      @if (deaths().length > 0) {
        <ol class="glass">
          @for (death of deaths(); track death.id) {
            <li>
              <div class="death">
                <span [id]="'time-' + death.id">{{ death.time }}</span>
                <span class="player">
                  <span class="mark" [style.background]="death.color"></span>
                  <span>
                    @if (death.playerClass; as playerClass) {
                      <app-class-icon [playerClass]="playerClass" />
                    }
                    <button
                      type="button"
                      [attr.aria-expanded]="death.isOpen"
                      [attr.aria-describedby]="'time-' + death.id + ' cause-' + death.id"
                      (click)="toggle(death.id)"
                    >
                      {{ death.name }}
                    </button>
                    &ngsp;<span class="detail">{{ death.playerClass }}</span>
                  </span>
                </span>
                <span class="cause" [id]="'cause-' + death.id">
                  <span><app-spell-icon [spellId]="death.spellId" /> {{ death.cause }}</span>
                  &ngsp;<span class="detail">{{ death.blow }}</span>
                </span>
              </div>
              @if (death.isOpen) {
                <app-death-recap
                  [death]="death.death"
                  [players]="players()"
                  [timeline]="death.timeline"
                />
              }
            </li>
          }
        </ol>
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
    p {
      margin: 0;
    }
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
      overflow: hidden;
      /* Nothing must stick out, because it would be cut off. */
      overflow-wrap: anywhere;
    }
    li + li {
      border-top: 1px solid var(--border);
    }
    .death {
      display: grid;
      position: relative;
      grid-template-columns: 2.75rem minmax(0, 1fr);
      gap: 0 1rem;
      padding: 0.625rem 1.25rem 0.625rem 2.5rem;
      font-variant-numeric: tabular-nums;
    }
    .death:hover {
      background: var(--hover);
    }
    .player {
      display: flex;
      gap: 0.5rem;
      align-items: baseline;
    }
    .mark {
      flex: none;
      align-self: stretch;
      width: 0.25rem;
      margin-block: 0.125rem;
      border-radius: 0.125rem;
      background: var(--accent);
      /* The high contrast mode of Windows would remove the color. */
      forced-color-adjust: none;
    }
    button[aria-expanded] {
      margin-right: 0.25rem;
      padding: 0;
      border: none;
      background: none;
      font-weight: 700;
      text-align: left;
    }
    /* Covers the row, so that a click anywhere on it opens the death. */
    button[aria-expanded]::after {
      position: absolute;
      inset: 0;
      content: '';
    }
    /* An arrow to the right, which goes down when the death is open. */
    button[aria-expanded]::before {
      position: absolute;
      top: 1.125rem;
      left: 1.125rem;
      width: 0.375rem;
      height: 0.375rem;
      border: solid var(--text-muted);
      border-width: 2px 2px 0 0;
      content: '';
      rotate: 45deg;
    }
    button[aria-expanded='true']::before {
      rotate: 135deg;
    }
    .cause {
      display: flex;
      grid-column: 2;
      flex-wrap: wrap;
      gap: 0 1.25rem;
      align-items: baseline;
      justify-content: space-between;
    }
    app-class-icon {
      margin-right: 0.375rem;
    }
    app-spell-icon {
      margin-right: 0.25rem;
    }
    .detail {
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    /* There is enough room to have all of it on the same line. */
    @media (min-width: 56rem) {
      .death {
        grid-template-columns: 2.75rem minmax(0, 1fr) minmax(0, 2fr);
      }
      .cause {
        grid-column: auto;
      }
    }
  `,
})
export class DeathList {
  private readonly address = inject(PageAddress);
  private readonly region = viewChild.required<ElementRef<HTMLElement>>('region');

  readonly fight = input.required<Fight>();

  protected readonly formatTime = formatTime;

  /** By GUID. */
  protected readonly players = computed(
    () => new Map(this.fight().players.map((player) => [player.guid, player])),
  );
  protected readonly allDeaths = computed(() => findDeaths(this.fight()));

  /** What the visitor chose: a player, a part of the fight, and the deaths that are open. */
  protected readonly options = computed(() => listPlayers(this.fight()));
  protected readonly player = computed(() => {
    const choice = this.address.choices().get('player');
    return this.options().find(({ id }) => id === choice);
  });
  private readonly duration = computed(() => measureFight(this.fight()));
  protected readonly range = computed(() => {
    const choices = this.address.choices();
    return readRange(choices.get('from'), choices.get('to'), this.duration());
  });
  protected readonly isWhole = computed(() => isWholeFight(this.range(), this.duration()));
  private readonly opened = computed(() => new Set(this.address.choices().getAll('death')));

  protected readonly deaths = computed(() =>
    this.allDeaths()
      .map((death, index) => this.describe(death, index.toString()))
      .filter(({ death }) => this.isChosen(death)),
  );

  /** Explains why there is nothing to show, such as `Ilvara did not die in this try.` */
  protected readonly nothing = computed(() => {
    if (this.deaths().length > 0) {
      return '';
    }
    if (this.allDeaths().length === 0) {
      return 'Nobody died in this try.';
    }
    const player = this.player();
    const who = player ? `${player.name} did not die` : 'Nobody died';
    return `${who} in this ${this.isWhole() ? 'try' : 'part of the fight'}.`;
  });

  /**
   * Shows only one player, or all of them again if there is no ID. Forgets how the other analyses were
   * grouped, because a table by player would only have a single row now.
   */
  protected choosePlayer(player?: string): void {
    this.address.change({ player, by: null });
  }

  protected showWholeFight(): void {
    this.address.change({ from: null, to: null }, { replaceUrl: true });
    // The button that has the focus disappears.
    this.region().nativeElement.focus({ preventScroll: true });
  }

  /** Opens a death, or closes it. The back button does not undo that, but leaves the list. */
  protected toggle(id: string): void {
    const opened = new Set(this.opened());
    if (!opened.delete(id)) {
      opened.add(id);
    }
    this.address.change({ death: [...opened] }, { replaceUrl: true });
  }

  private isChosen({ player, time }: Death): boolean {
    const chosen = this.player()?.id ?? player;
    return player === chosen && isInRange(time, this.range(), this.duration());
  }

  /** The ID is the position of the death among all those of the fight. */
  private describe(death: Death, id: string) {
    const { killingBlow, time } = death;
    const { name, playerClass } = nameGroup(killingBlow, 'player', this.players());
    return {
      id,
      death,
      time: formatTime(time / 1000),
      name,
      playerClass,
      color: classColor(playerClass),
      spellId: spellOf(killingBlow),
      cause: nameCause(killingBlow, this.players()),
      blow: describeBlow(killingBlow),
      isOpen: this.opened().has(id),
      timeline: linkToDeath(death, id, this.duration()),
    };
  }
}
