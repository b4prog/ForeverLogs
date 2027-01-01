import {
  afterRenderEffect,
  Component,
  computed,
  DOCUMENT,
  effect,
  type ElementRef,
  inject,
  input,
  linkedSignal,
  numberAttribute,
  resource,
  viewChild,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import type { Fight } from '../combat-log/fight';
import { formatStart, nameRaids, UNREADABLE_LOGS } from '../library/describe-log';
import { describeTry, nameFight, nameTry } from '../library/describe-try';
import { LogLibrary } from '../library/log-library';
import { LOG_SOURCE } from '../library/log-source';
import { findTries } from '../library/stored-log';
import { PlayerReports } from '../player-report/player-reports';
import { openRoom } from '../room/open-room';
import { ShareButton } from '../share/share-button';
import { NO_SURVIVAL } from '../survival-view/survival-choices';
import { SurvivalView } from '../survival-view/survival-view';
import { ActionMeter } from './action-meter';
import { ACTION_VIEWS } from './action-view';
import { ANALYSES, DAMAGE_DONE } from './analysis';
import { AuraMeter } from './aura-meter';
import { AURA_VIEWS } from './aura-view';
import { DeathList } from './death-list';
import { FightMeter } from './fight-meter';
import { FightRoom, ROOM_VIEWS } from './fight-room';
import { LinkGroup } from './link-group';
import type { MeterChoices } from './meter-choices';

const PLAYERS = { id: 'players', name: 'Player analysis' };
const SURVIVABILITY = { id: 'survivability', name: 'Survivability' };

/** What the page can show of a try, in the order of its links. */
const VIEWS = [
  ...ANALYSES,
  ...AURA_VIEWS,
  ...ACTION_VIEWS,
  { id: 'deaths', name: 'Deaths' },
  SURVIVABILITY,
  PLAYERS,
  ...ROOM_VIEWS,
];

/** A view of a try. */
interface Shown {
  view: (typeof VIEWS)[number];
  fight: Fight;
}

/** Opens a try of a stored log, to analyze it. The visitor can switch to the others at the same boss. */
@Component({
  selector: 'app-fight-page',
  imports: [
    ActionMeter,
    AuraMeter,
    DeathList,
    FightMeter,
    FightRoom,
    LinkGroup,
    PlayerReports,
    RouterLink,
    ShareButton,
    SurvivalView,
  ],
  template: `
    @if (log(); as log) {
      <div class="top">
        <!-- A shared file can have this try alone. -->
        @if (!source.isSharedFile || log.fights.length > 1) {
          <a class="back" [routerLink]="['/logs', log.startTime]">Back to {{ nameRaids(log) }}</a>
        }
        @if (!source.isSharedFile && summary(); as summary) {
          <app-share-button [log]="log" [only]="summary" />
        }
      </div>
    }
    @if (summary(); as summary) {
      <h1>{{ nameFight(summary) }}</h1>
      <p class="lead facts">{{ describeTry(summary) }} · {{ formatStart(summary) }}</p>
      @if (tryLinks().length > 1) {
        <nav class="tries" aria-label="Fights against this boss">
          <app-link-group label="Fights" [options]="tryLinks()" [current]="position().toString()" />
        </nav>
      }
      @if (fight(); as fight) {
        <nav #nav class="views glass" aria-label="Analyses of this try">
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
        <!-- While the next try opens, the page already has its address. A link in here would change that. -->
        <div [inert]="opening.isLoading()">
          <!-- Each view starts anew. After one that crashed, the visitor can still open the others. -->
          @for (shown of [shown()]; track shown) {
            @boundary {
              @if (analysis(); as analysis) {
                <app-fight-meter #meter [fight]="fight" [analysis]="analysis" />
              } @else if (auraView(); as auraView) {
                <app-aura-meter #meter [fight]="fight" [view]="auraView" />
              } @else if (actionView(); as actionView) {
                <app-action-meter #meter [fight]="fight" [view]="actionView" />
              } @else if (roomView(); as roomView) {
                <app-fight-room [fight]="fight" [room]="room" [view]="roomView" />
              } @else if (shown?.view === survivability) {
                <app-survival-view #meter [fight]="fight" />
              } @else if (shown?.view === players) {
                <app-player-reports [fight]="fight" />
              } @else {
                <app-death-list [fight]="fight" />
              }
            } @error {
              <p role="alert">
                Something went wrong, so this view is missing. Reload this page to try again, or
                choose another view.
              </p>
            }
          }
        </div>
      } @else if (opening.error()) {
        <p>
          This browser could not open the try.
          @if (source.isSharedFile) {
            Open the file in a newer browser. If that does not help either, the file is damaged: ask
            for it again.
          } @else {
            If that happens again, delete the log and import its file again.
          }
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
    /*
     * This is no running text, so its line may be longer. If only some tries needed a second one, such as those
     * with several bosses, the links to the tries would move.
     */
    .facts {
      max-width: none;
    }
    .tries {
      margin-top: 1.5rem;
      font-weight: 400;
    }
    /* All of them are on a single line of glass if the window has room for that. */
    .views {
      gap: 0;
      width: fit-content;
      margin-block: 1.5rem;
      padding: 0.25rem;
    }
    .views a {
      border-radius: 0.75rem;
    }
    /*
     * Fades the try before, while the next one opens. It starts late, because most open so fast that it
     * would only flicker. Without a duration, the browser would not show it while it is busy with the log.
     */
    [inert] {
      opacity: 0.5;
      transition: opacity 0.3s 0.5s;
    }
  `,
})
export class FightPage {
  protected readonly players = PLAYERS;
  protected readonly survivability = SURVIVABILITY;
  protected readonly library = inject(LogLibrary);
  protected readonly source = inject(LOG_SOURCE);
  protected readonly unreadable = UNREADABLE_LOGS;
  protected readonly nameRaids = nameRaids;
  protected readonly nameFight = nameFight;
  protected readonly describeTry = describeTry;
  protected readonly formatStart = formatStart;

  /** The start of the recording, which the address of the page has. */
  readonly startTime = input.required({ transform: numberAttribute });

  /** The position of the fight in the log, which the address of the page has. */
  readonly position = input.required({ transform: numberAttribute });

  /** What to show of the fight, which the address of the page can have. */
  readonly show = input<string>();

  /** The view that the visitor chose. The page shows it as soon as the try is open. */
  protected readonly view = computed(
    () => VIEWS.find(({ id }) => id === this.show()) ?? DAMAGE_DONE,
  );
  private readonly shownId = computed(() => this.shown()?.view.id);
  /** Missing for a view that is not about adding up hits. */
  protected readonly analysis = computed(() => ANALYSES.find(({ id }) => id === this.shownId()));
  /** Missing for a view that is not about auras. */
  protected readonly auraView = computed(() => AURA_VIEWS.find(({ id }) => id === this.shownId()));
  /** Missing for a view that is not about casts, interrupts or dispels. */
  protected readonly actionView = computed(() =>
    ACTION_VIEWS.find(({ id }) => id === this.shownId()),
  );
  /** Missing for a view that is not about where everybody was. */
  protected readonly roomView = computed(() => ROOM_VIEWS.find(({ id }) => id === this.shownId()));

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
      at: null,
      ...NO_SURVIVAL,
    };
    // The next try has the address before the page shows it.
    const range = this.opening.isLoading() ? undefined : this.meter()?.rangeChoices();
    return VIEWS.map(({ id, name }) => ({
      id,
      name,
      choices: { show: id, ...forgotten, ...range },
    }));
  });

  protected readonly log = computed(() => this.library.find(this.startTime()));
  private readonly tries = computed(() => findTries(this.log()?.fights ?? [], this.position()));
  protected readonly summary = computed(() =>
    this.tries().find(({ position }) => position === this.position()),
  );
  /**
   * The links to all tries at this boss. The view and what the visitor chose there stay, except for what is
   * about a moment of this try: the part of the fight, the time of the replay, the open deaths and the open hit.
   */
  protected readonly tryLinks = computed(() =>
    this.tries().map((fight) => ({
      id: fight.position.toString(),
      name: nameTry(fight),
      path: ['/logs', this.startTime(), fight.position],
      choices: { from: null, to: null, at: null, death: null, hit: null },
    })),
  );

  protected readonly opening = resource({
    params: () => ({ startTime: this.startTime(), position: this.position() }),
    loader: ({ params }) => this.source.openFight(params.startTime, params.position),
  });
  /**
   * What the page shows. While another try opens, this still is the view of the one before. Otherwise, the page
   * would be empty for a moment, and so short that the links to the tries move away from the pointer.
   *
   * If the visitor chooses another view in that time, it waits for the next try too. A view of the old one would
   * take the address of the next one for its own.
   */
  protected readonly shown = linkedSignal<
    { isOpening: boolean; opened?: Shown },
    Shown | undefined
  >({
    source: () => ({
      isOpening: this.opening.isLoading(),
      opened: this.opening.hasValue()
        ? { view: this.view(), fight: this.opening.value() }
        : undefined,
    }),
    computation: ({ isOpening, opened }, previous) => (isOpening ? previous?.value : opened),
  });
  protected readonly fight = computed(() => this.shown()?.fight);

  /** What tells one room from another. All tries at a boss are in the same one. */
  private readonly place = computed(
    () => {
      const [log, fight] = [this.log(), this.fight()];
      return this.roomView() && log && fight ? { log, encounterId: fight.encounterId } : undefined;
    },
    { equal: (one, other) => one?.log === other?.log && one?.encounterId === other?.encounterId },
  );
  /** Only opens for a view that needs it, and stays open for the next try. */
  protected readonly room = resource({
    params: () => this.place(),
    loader: ({ params }) => openRoom(this.source, params.log, params.encounterId),
  });

  constructor() {
    const title = inject(Title);
    effect(() => {
      const summary = this.summary();
      const name = summary && `${nameFight(summary)}, ${this.view().name.toLowerCase()}`;
      title.setTitle(`${name ?? 'Try'} - ForeverLogs`);
    });
    const document = inject(DOCUMENT);
    let hadFocus = false;
    // Runs before the page shows another view, or waits for another try.
    effect(() => {
      this.shown();
      this.opening.isLoading();
      hadFocus = document.activeElement !== document.body;
    });
    // What has the focus can go away with its view, such as a link that opens another one. While the next try
    // opens, nothing in the view can have it either.
    afterRenderEffect(() => {
      this.shown();
      this.opening.isLoading();
      const { activeElement } = document;
      if (hadFocus && (activeElement === document.body || activeElement?.closest('[inert]'))) {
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
