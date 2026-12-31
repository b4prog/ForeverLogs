import { Component, computed, inject, input } from '@angular/core';
import type { Params } from '@angular/router';
import type { Fight } from '../combat-log/fight';
import { findRecorder } from '../combat-log/find-recorder';
import { LinkGroup } from '../fight/link-group';
import { namePlayer, shortenNames } from '../fight/name-player';
import { PageAddress } from '../fight/page-address';
import { FightRecord } from '../player-analysis/fight-record';
import { FilterSelect } from '../shared/filter-select';
import { groupByRole } from './describe-player';
import { PlayerReport } from './player-report';

/** Has a tab for each player of a fight, with what the player did well and what to improve. */
@Component({
  selector: 'app-player-reports',
  imports: [FilterSelect, LinkGroup, PlayerReport],
  providers: [PageAddress],
  template: `
    <h2 class="visually-hidden">Player analysis</h2>
    @if (player(); as player) {
      <nav aria-label="Players">
        @for (group of tabs(); track group.id) {
          <app-link-group [label]="group.name" [options]="group.options" [current]="player.guid" />
        }
      </nav>
      <app-filter-select
        label="Player"
        [options]="options()"
        [selected]="player.guid"
        (chosen)="choose($event)"
      />
      <app-player-report [raid]="raid()" [player]="player" />
    } @else {
      <p>The log does not name any player of this try.</p>
    }
  `,
  styles: `
    nav {
      display: grid;
      font-weight: 400;
      --label-width: 4.25rem;
    }
    app-filter-select {
      display: none;
    }
    /* There is no room for so many tabs. */
    @media (max-width: 48rem) {
      nav {
        display: none;
      }
      app-filter-select {
        display: block;
      }
    }
  `,
})
export class PlayerReports {
  private readonly address = inject(PageAddress);

  readonly fight = input.required<Fight>();

  protected readonly raid = computed(() => new FightRecord(this.fight()));
  private readonly groups = computed(() => groupByRole(this.raid()));
  private readonly players = computed(() => this.groups().flatMap(({ players }) => players));
  /** Without a choice, this is who recorded the log. */
  protected readonly player = computed(() => {
    const [first] = this.players();
    const find = (guid?: string | null) => this.players().find((player) => player.guid === guid);
    return find(this.address.choices().get('player')) ?? find(findRecorder(this.fight())) ?? first;
  });

  protected readonly tabs = computed(() => {
    const names = new Map(shortenNames(this.players()).map(({ guid, name }) => [guid, name]));
    return this.groups().map(({ id, name, players }) => ({
      id,
      name,
      options: players.map(({ guid, playerClass }) => ({
        id: guid,
        name: namePlayer(names.get(guid)),
        playerClass,
        choices: openPlayer(guid),
      })),
    }));
  });
  protected readonly options = computed(() =>
    this.players().map(({ guid, name }) => ({ id: guid, name: namePlayer(name) })),
  );

  protected choose(player?: string): void {
    this.address.change(openPlayer(player));
  }
}

/** Forgets how the other analyses were grouped: see `DeathList`. */
function openPlayer(player?: string): Params {
  return { player, by: null };
}
