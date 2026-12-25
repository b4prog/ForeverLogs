import {
  Component,
  computed,
  effect,
  inject,
  input,
  numberAttribute,
  resource,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { formatStart, nameRaids, UNREADABLE_LOGS } from '../library/describe-log';
import { describeTry, nameTry } from '../library/describe-try';
import { openFight } from '../library/log-database';
import { LogLibrary } from '../library/log-library';
import { numberTries } from '../library/stored-log';
import { DamageDone } from './damage-done';

/** Opens a try of a stored log, to analyze it. */
@Component({
  selector: 'app-fight-page',
  imports: [DamageDone, RouterLink],
  template: `
    @if (log(); as log) {
      <a [routerLink]="['/logs', log.startTime]">Back to {{ nameRaids(log) }}</a>
    }
    @if (summary(); as summary) {
      <h1>{{ nameTry(summary) }}</h1>
      <p class="lead">{{ describeTry(summary) }} · {{ formatStart(summary) }}</p>
      @if (fight.hasValue()) {
        <app-damage-done [fight]="fight.value()" />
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
  `,
})
export class FightPage {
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
    // The title of the route stays until the log is there.
    effect(() => {
      const summary = this.summary();
      if (summary) {
        title.setTitle(`${nameTry(summary)} - ForeverLogs`);
      }
    });
  }
}
