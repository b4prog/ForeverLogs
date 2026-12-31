import {
  afterRenderEffect,
  Component,
  computed,
  DOCUMENT,
  effect,
  type ElementRef,
  inject,
  input,
  numberAttribute,
  resource,
  viewChild,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { formatStart, nameRaids, UNREADABLE_LOGS } from '../library/describe-log';
import { describeTry, nameTry } from '../library/describe-try';
import { openFight } from '../library/log-database';
import { LogLibrary } from '../library/log-library';
import { numberTries } from '../library/stored-log';
import { PlayerReports } from '../player-report/player-reports';
import { ActionMeter } from './action-meter';
import { ACTION_VIEWS } from './action-view';
import { ANALYSES, DAMAGE_DONE } from './analysis';
import { AuraMeter } from './aura-meter';
import { AURA_VIEWS } from './aura-view';
import { DeathList } from './death-list';
import { FightMeter } from './fight-meter';
import { FightRoom, ROOM_VIEWS } from './fight-room';
import type { MeterChoices } from './meter-choices';

const PLAYERS = { id: 'players', name: 'Player analysis' };

/** What the page can show of a try, in the order of its links. */
const VIEWS = [
  ...ANALYSES,
  ...AURA_VIEWS,
  ...ACTION_VIEWS,
  { id: 'deaths', name: 'Deaths' },
  PLAYERS,
  ...ROOM_VIEWS,
];

/** Opens a try of a stored log, to analyze it. */
@Component({
  selector: 'app-fight-page',
  imports: [ActionMeter, AuraMeter, DeathList, FightMeter, FightRoom, PlayerReports, RouterLink],
  template: `
    @if (log(); as log) {
      <a [routerLink]="['/logs', log.startTime]">Back to {{ nameRaids(log) }}</a>
    }
    @if (summary(); as summary) {
      <h1>{{ nameTry(summary) }}</h1>
      <p class="lead">{{ describeTry(summary) }} · {{ formatStart(summary) }}</p>
      @if (fight.hasValue()) {
        <nav #nav aria-label="Analyses of this try">
          @for (link of links(); track link.id) {
            <a
              [routerLink]="[]"
              [queryParams]="link.choices"
              queryParamsHandling="merge"
              scroll="manual"
              [attr.aria-current]="link.id === view().id ? 'page' : null"
              >{{ link.name }}</a
            >
          }
        </nav>
        <!-- Each view starts anew. After one that crashed, the visitor can still open the others. -->
        @for (shown of [view()]; track shown.id) {
          @boundary {
            @if (analysis(); as analysis) {
              <app-fight-meter #meter [fight]="fight.value()" [analysis]="analysis" />
            } @else if (auraView(); as auraView) {
              <app-aura-meter #meter [fight]="fight.value()" [view]="auraView" />
            } @else if (actionView(); as actionView) {
              <app-action-meter #meter [fight]="fight.value()" [view]="actionView" />
            } @else if (room(); as room) {
              <app-fight-room [fight]="fight.value()" [log]="room.log" [view]="room.view" />
            } @else if (view() === players) {
              <app-player-reports [fight]="fight.value()" />
            } @else {
              <app-death-list [fight]="fight.value()" />
            }
          } @error {
            <p role="alert">
              Something went wrong, so this view is missing. Reload this page to try again, or
              choose another view.
            </p>
          }
        }
      } @else if (fight.error()) {
        <p>
          This browser could not open the try. If that happens again, delete the log and import its
          file again.
        </p>
      }
    } @else if (library.hasFailed()) {
      <h1>This try could not be opened</h1>
      <p class="lead">{{ unreadable }}</p>
    } @else if (!library.isLoading()) {
      <h1>Try not found</h1>
      <p class="lead">
        This browser does not have this try. A log only opens in the browser that imported it.
        <a routerLink="/">Go to your logs</a>
      </p>
    }
  `,
  styles: `
    h1 {
      margin-top: 1rem;
    }
    /* The text of the first link is in line with the rest of the page. */
    nav {
      margin: 2rem -0.5rem 1.5rem;
    }
  `,
})
export class FightPage {
  protected readonly players = PLAYERS;
  protected readonly library = inject(LogLibrary);
  protected readonly unreadable = UNREADABLE_LOGS;
  protected readonly nameRaids = nameRaids;
  protected readonly nameTry = nameTry;
  protected readonly describeTry = describeTry;
  protected readonly formatStart = formatStart;

  /** The start of the recording, which the address of the page has. */
  readonly startTime = input.required({ transform: numberAttribute });

  /** The position of the fight in the log, which the address of the page has. */
  readonly position = input.required({ transform: numberAttribute });

  /** What to show of the fight, which the address of the page can have. */
  readonly show = input<string>();

  protected readonly view = computed(
    () => VIEWS.find(({ id }) => id === this.show()) ?? DAMAGE_DONE,
  );
  /** Missing for a view that is not about adding up hits. */
  protected readonly analysis = computed(() => ANALYSES.find(({ id }) => id === this.view().id));
  /** Missing for a view that is not about auras. */
  protected readonly auraView = computed(() => AURA_VIEWS.find(({ id }) => id === this.view().id));
  /** Missing for a view that is not about casts, interrupts or dispels. */
  protected readonly actionView = computed(() =>
    ACTION_VIEWS.find(({ id }) => id === this.view().id),
  );
  /** The log has every try in the same room. Missing for a view that is not about where everybody was. */
  protected readonly room = computed(() => {
    const view = ROOM_VIEWS.find(({ id }) => id === this.view().id);
    const log = this.log();
    return view && log && { view, log };
  });

  private readonly nav = viewChild<ElementRef<HTMLElement>>('nav');
  /**
   * Missing for the deaths, the replay and the heatmap, which only have the part of the fight that the
   * address has.
   */
  private readonly meter = viewChild<Pick<MeterChoices, 'rangeChoices'>>('meter');
  /**
   * The links to the views. The player and the part of the fight stay, and the other choices only fit the
   * view that has them. The part can be so new that the address does not have it yet.
   */
  protected readonly links = computed(() => {
    const forgotten = {
      on: null,
      ability: null,
      target: null,
      source: null,
      death: null,
      at: null,
    };
    const range = this.meter()?.rangeChoices();
    return VIEWS.map(({ id, name }) => ({
      id,
      name,
      choices: { show: id, ...forgotten, ...range },
    }));
  });

  protected readonly log = computed(() => this.library.find(this.startTime()));
  protected readonly summary = computed(
    () => numberTries(this.log()?.fights ?? [])[this.position()],
  );
  protected readonly fight = resource({
    params: () => ({ startTime: this.startTime(), position: this.position() }),
    loader: ({ params }) => openFight(params.startTime, params.position),
  });

  constructor() {
    const title = inject(Title);
    effect(() => {
      const summary = this.summary();
      const name = summary && `${nameTry(summary)}, ${this.view().name.toLowerCase()}`;
      title.setTitle(`${name ?? 'Try'} - ForeverLogs`);
    });
    const document = inject(DOCUMENT);
    let hadFocus = false;
    // Runs before the page shows another view.
    effect(() => {
      this.view();
      hadFocus = document.activeElement !== document.body;
    });
    // A link in one view can open another one. It goes away with its view, and the focus with it.
    afterRenderEffect(() => {
      this.view();
      if (hadFocus && document.activeElement === document.body) {
        this.focusView();
      }
    });
  }

  /** Moves the focus to the link of the view that the page shows. */
  private focusView(): void {
    const link = this.nav()?.nativeElement.querySelector<HTMLElement>('[aria-current]');
    link?.focus({ preventScroll: true });
  }
}
