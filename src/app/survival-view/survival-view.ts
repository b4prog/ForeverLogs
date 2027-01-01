import { Component, computed, input } from '@angular/core';
import type { Fight } from '../combat-log/fight';
import { LinkGroup, type LinkOption } from '../fight/link-group';
import { namePlayer } from '../fight/name-player';
import { PageAddress } from '../fight/page-address';
import { FilterSelect } from '../shared/filter-select';
import { findProtectedTime } from '../survival-analysis/find-active-time';
import { findMoments } from '../survival-analysis/find-moments';
import type { Impact } from '../survival-analysis/find-impacts';
import { findStrikes } from '../survival-analysis/find-strikes';
import { summarizeSurvival } from '../survival-analysis/summarize-survival';
import { FightOverview } from './fight-overview';
import { HitInspector } from './hit-inspector';
import { listSpells } from './list-spells';
import { MomentList } from './moment-list';
import { SpellTable } from './spell-table';
import { StrikeTable } from './strike-table';
import { SurvivalChoices } from './survival-choices';
import { SurvivalSummaryView } from './survival-summary';
import { SurvivalTimeline } from './survival-timeline';
import { openWindow } from './time-window';
import { TimelineToolbar } from './timeline-toolbar';

/** Shows how a player survived a fight, or why not: each hit, the health, and what protected the player. */
@Component({
  selector: 'app-survival-view',
  imports: [
    FightOverview,
    FilterSelect,
    HitInspector,
    LinkGroup,
    MomentList,
    SpellTable,
    StrikeTable,
    SurvivalSummaryView,
    SurvivalTimeline,
    TimelineToolbar,
  ],
  providers: [PageAddress],
  host: { '(window:popstate)': 'choices.forgetRange()' },
  template: `
    <h2 class="visually-hidden">Survivability</h2>
    <div class="players">
      @if (tanks().length > 0) {
        <app-link-group
          label="Tanks"
          [options]="tanks()"
          [current]="choices.player()?.guid ?? ''"
        />
      }
      <app-filter-select
        label="Player"
        [isPlain]="true"
        [usual]="choices.player() ? undefined : 'Choose a player'"
        [options]="choices.options()"
        [selected]="choices.player()?.guid"
        (chosen)="choices.choosePlayer($event)"
      />
    </div>
    @if (choices.player(); as player) {
      <app-survival-summary
        [summary]="summary()"
        [deaths]="choices.deaths().length"
        [players]="choices.players()"
        [scope]="scope()"
        (deathOpened)="openFirstDeath()"
        (hitOpened)="openHit($event)"
        (timeOpened)="choices.showTime($event)"
      />
      <div class="cards" [class.with-hit]="choices.hit()">
        <section class="timeline glass" aria-labelledby="timeline-title">
          <h3 id="timeline-title" class="visually-hidden">
            Timeline of {{ namePlayer(player.name) }}
          </h3>
          <app-fight-overview
            [impacts]="survival().impacts"
            [dead]="survival().dead"
            [duration]="choices.duration()"
            [(range)]="choices.range"
          />
          <app-timeline-toolbar [choices]="choices" />
          @if (survival().impacts.length === 0) {
            <p>The log has no attack on this player.</p>
          }
          <app-survival-timeline [choices]="choices" />
        </section>
        @if (choices.hit(); as hit) {
          <app-hit-inspector
            [cover]="hit"
            [players]="choices.players()"
            [replay]="choices.openReplay(hit.impact.time)"
            [isMarked]="choices.isMarked(hit)"
            (closed)="choices.openHit()"
            (marked)="choices.markAbilityOf(hit)"
          />
        }
        @if (choices.marked(); as marked) {
          <app-strike-table
            [name]="marked.name"
            [strikes]="strikes()"
            [players]="choices.players()"
            [protectedTime]="protectedTime()"
            [hit]="choices.hit()"
            (opened)="choices.showHit($event)"
          />
        }
        <app-moment-list
          [moments]="moments()"
          [window]="window()"
          [players]="choices.players()"
          [death]="choices.reviewed()"
          [hit]="choices.hit()"
          (opened)="choices.showHit($event)"
        />
        <app-spell-table
          [spells]="spells()"
          [pins]="choices.pins()"
          (pinned)="choices.togglePin($event)"
        />
      </div>
    } @else if (choices.isMissing()) {
      <p>This player was not in this try. Choose somebody else, or go to another try.</p>
    } @else {
      <p>The log does not name any player of this try.</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
    }
    .players {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1.5rem;
      align-items: center;
    }
    .cards {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1.25rem;
    }
    .timeline {
      display: grid;
      align-content: start;
      gap: 0.75rem;
      min-width: 0;
      padding: 1rem 1.25rem;
    }
    p {
      margin: 0;
    }
    /* With enough room, the hit that the visitor looks at stays next to everything else. */
    @media (min-width: 76rem) {
      .with-hit {
        grid-template-columns: minmax(0, 1fr) 21rem;
      }
      app-hit-inspector {
        position: sticky;
        top: 5rem;
        grid-row: 1 / span 4;
        grid-column: 2;
        align-self: start;
      }
    }
  `,
})
export class SurvivalView {
  readonly fight = input.required<Fight>();

  protected readonly namePlayer = namePlayer;
  protected readonly choices = new SurvivalChoices(this.fight);
  /** As in `SavedRange`. */
  readonly rangeChoices = this.choices.rangeChoices;

  protected readonly survival = this.choices.survival;
  protected readonly window = computed(() =>
    openWindow(this.choices.range(), this.choices.duration()),
  );
  protected readonly tanks = computed<LinkOption[]>(() =>
    this.choices.tanks().flatMap((guid) => {
      const player = this.choices.players().get(guid);
      return player
        ? {
            id: guid,
            name: namePlayer(player.name),
            playerClass: player.playerClass,
            choices: this.choices.openPlayer(guid),
          }
        : [];
    }),
  );
  protected readonly summary = computed(() =>
    summarizeSurvival(
      this.survival(),
      this.choices.covers().map(({ impact }) => impact),
    ),
  );
  /** What the visitor chose of the attacks. Empty for all of them. */
  protected readonly scope = computed(() =>
    [this.choices.ability()?.name, this.choices.source()?.name]
      .filter((name) => name !== undefined)
      .join(' from '),
  );
  protected readonly strikes = computed(() =>
    findStrikes(
      this.choices.stops(),
      this.choices.record().findOccurrences(),
      this.survival().guid,
    ),
  );
  protected readonly protectedTime = computed(() => {
    const [first] = this.choices.stops();
    return first && findProtectedTime(this.survival(), first.impact, this.choices.record().context);
  });
  protected readonly moments = computed(() =>
    findMoments(this.fight(), this.survival(), this.choices.record().defenses),
  );
  protected readonly spells = computed(() =>
    listSpells(this.survival(), this.choices.record(), this.choices.players()),
  );

  protected openFirstDeath(): void {
    const [first] = this.choices.deaths();
    if (first) {
      this.choices.showDeath(first);
    }
  }

  protected openHit({ index }: Impact): void {
    const cover = this.choices.covers().find(({ impact }) => impact.index === index);
    if (cover) {
      this.choices.showHit(cover);
    }
  }
}
