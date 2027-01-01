import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import {
  provideRouter,
  type Routes,
  withComponentInputBinding,
  withHashLocation,
  withInMemoryScrolling,
} from '@angular/router';
import { FightPage } from '../fight/fight-page';
import { LogPage } from '../library/log-page';
import { LOG_SOURCE, type LogSource } from '../library/log-source';
import type { StoredLog } from '../library/stored-log';
import { openSharedFight, readSharedLog } from '../share/shared-log';

/** Lets the viewer show the log that its page has. Fails if the page does not have any. */
export function configureViewer(page: ParentNode): ApplicationConfig {
  const log = readSharedLog(page);
  const source: LogSource = {
    isSharedFile: true,
    listLogs: () => Promise.resolve([log]),
    openFight: (_, position) => openSharedFight(page, position),
  };
  return {
    providers: [
      provideBrowserGlobalErrorListeners(),
      provideRouter(
        listRoutes(log),
        // A file on a disk has no other address than its own, except for what follows the `#`.
        withHashLocation(),
        withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
        withComponentInputBinding(),
      ),
      { provide: LOG_SOURCE, useValue: source },
    ],
  };
}

/**
 * The pages have the same addresses as on the site, because they link to each other. Any other address leads to what
 * was shared: the list of the tries, or the only try.
 */
function listRoutes({ startTime, fights }: StoredLog): Routes {
  const list = `logs/${startTime.toString()}`;
  return [
    { path: list, component: LogPage, data: { startTime } },
    {
      path: `${list}/:position`,
      component: FightPage,
      data: { startTime },
      canMatch: [(_, segments) => fights[Number(segments.at(-1)?.path)] !== undefined],
    },
    { path: '**', redirectTo: fights.length === 1 ? `/${list}/0` : `/${list}` },
  ];
}
