import { Location } from '@angular/common';
import {
  type ApplicationConfig,
  ErrorHandler,
  inject,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import {
  type NavigationError,
  PreloadAllModules,
  provideRouter,
  RedirectCommand,
  Router,
  withComponentInputBinding,
  withHashLocation,
  withInMemoryScrolling,
  withNavigationErrorHandler,
  withPreloading,
} from '@angular/router';
import { NOT_LOADED, routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      // GitHub Pages only serves files. Browsers never send it what follows the `#`.
      withHashLocation(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
      withComponentInputBinding(),
      // A new version replaces the files. An open tab keeps working if it has loaded every page.
      withPreloading(PreloadAllModules),
      withNavigationErrorHandler(showNotLoaded),
    ),
  ],
};

/**
 * Tells the visitor that a page did not load, instead of nothing. The address becomes the one of that page,
 * so that a reload tries again. The router could change it too, but would open the message after a reload.
 */
function showNotLoaded({ error, url }: NavigationError): RedirectCommand {
  inject(ErrorHandler).handleError(error);
  const location = inject(Location);
  if (!location.isCurrentPathEqualTo(url)) {
    location.go(url);
  }
  return new RedirectCommand(inject(Router).createUrlTree([NOT_LOADED]), {
    skipLocationChange: true,
  });
}
