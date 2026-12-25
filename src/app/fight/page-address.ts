import { inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, type NavigationExtras, type Params, Router } from '@angular/router';

/**
 * What the visitor chose on a page, such as a player. The address of the page has it. So it stays after
 * a refresh, and the back button goes back to the choice before.
 *
 * It has to know the route of the page, so each component that needs one provides it.
 */
@Injectable()
export class PageAddress {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly choices = toSignal(this.route.queryParamMap, { requireSync: true });

  /** Changes these choices and keeps all others. Forgets those that have no value. */
  change(choices: Params, extras: NavigationExtras = {}): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: choices,
      queryParamsHandling: 'merge',
      scroll: 'manual',
      ...extras,
    });
  }
}
