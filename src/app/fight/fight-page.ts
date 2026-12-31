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
import { openFight } from '../library/log-database';
import { LogLibrary } from '../library/log-library';
import { findTries } from '../library/stored-log';
import { PlayerReports } from '../player-report/player-reports';
import { openRoom } from '../room/open-room';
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

/** What the page can show of a try, in the order of its links. */
const VIEWS = [
  ...ANALYSES,
  ...AURA_VIEWS,
  ...ACTION_VIEWS,
  { id: 'deaths', name: 'Deaths' },
  PLAYERS,
  ...ROOM_VIEWS,
];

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
  ],
  template: `
    @if (log(); as log) {
      <a [routerLink]="['/logs', log.startTime]">Back to {{ nameRaids(log) }}</a>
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
        <div [attr.aria-busy]="opening.isLoading()">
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
              } @else if (view() === players) {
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
    /*
     * This is no running text, so its line may be longer. If only some tries needed a second one, such as those
     * with several bosses, the links to the tries would move.
     */
    .facts {
      max-width: none;
    }
    /* The text of the first link is in line with the rest of the page. */
    nav {
      margin: 2rem -0.5rem 1.5rem;
    }
    .tries {
      margin: 1.5rem 0 0;
      font-weight: 400;
    }
    /*
     * Fades the try before, while the next one opens. It starts late, because most open so fast that it
     * would only flicker. Without a duration, the browser would not show it while it is busy with the log.
     */
    [aria-busy='true'] {
      opacity: 0.5;
      transition: opacity 0.3s 0.5s;
    }
  `,
})
export class FightPage {
  protected readonly players = PLAYERS;
  protected readonly library = inject(LogLibrary);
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
  /** Missing for a view that is not about where everybody was. */
  protected readonly roomView = computed(() => ROOM_VIEWS.find(({ id }) => id === this.view().id));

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
   * about a moment of this try: the part of the fight, the time of the replay and the open deaths.
   */
  protected readonly tryLinks = computed(() =>
    this.tries().map((fight) => ({
      id: fight.position.toString(),
      name: nameTry(fight),
      path: ['/logs', this.startTime(), fight.position],
      choices: { from: null, to: null, at: null, death: null },
    })),
  );

  protected readonly opening = resource({
    params: () => ({ startTime: this.startTime(), position: this.position() }),
    loader: ({ params }) => openFight(params.startTime, params.position),
  });
  /**
   * The fight that the page shows. While another one opens, this still is the one before. Otherwise, the page
   * would be empty for a moment, and so short that the links to the tries move away from the pointer.
   */
  protected readonly fight = linkedSignal<
    { opened?: Fight; isOpening: boolean },
    Fight | undefined
  >({
    source: () => ({
      opened: this.opening.hasValue() ? this.opening.value() : undefined,
      isOpening: this.opening.isLoading(),
    }),
    computation: ({ opened, isOpening }, previous) => (isOpening ? previous?.value : opened),
  });
  /** Changes with the view and with the fight. */
  protected readonly shown = computed(() => ({ view: this.view(), fight: this.fight() }));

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
    loader: ({ params }) => openRoom(params.log, params.encounterId),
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
    // Runs before the page shows another view, or the same one of another try.
    effect(() => {
      this.shown();
      hadFocus = document.activeElement !== document.body;
    });
    // What has the focus can go away with its view, such as a link that opens another one.
    afterRenderEffect(() => {
      this.shown();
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
