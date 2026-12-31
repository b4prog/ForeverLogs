import { inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, type NavigationExtras, type Params, Router } from '@angular/router';
import { filter } from 'rxjs';

/**
 * What the visitor chose on a page, such as a player. The address of the page has it. So it stays after
 * a refresh, and the back button goes back to the choice before.
 *
 * It has to know the route of the page, so each component that needs one provides it.
 *
 * The page still shows a try for a moment when it already has the address of the next one. Until it is gone,
 * the view of that try neither follows the new address nor changes it.
 */
@Injectable()
export class PageAddress {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly path = this.readPath();

  readonly choices = toSignal(this.route.queryParamMap.pipe(filter(() => this.isOpen())), {
    requireSync: true,
  });

  /** Changes these choices and keeps all others. Forgets those that have no value. */
  change(choices: Params, extras: NavigationExtras = {}): void {
    if (this.isOpen()) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: choices,
        queryParamsHandling: 'merge',
        scroll: 'manual',
        ...extras,
      });
    }
  }

  /** Whether the page has not moved on to another try. The router keeps the route for all of them. */
  private isOpen(): boolean {
    return this.readPath() === this.path;
  }

  private readPath(): string {
    return this.route.snapshot.url.join('/');
  }
}
