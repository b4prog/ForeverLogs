import { type Routes } from '@angular/router';
import type { CountedPage } from './analytics/page-counter';
import { NotLoaded } from './not-loaded/not-loaded';

/** The path of the page that takes the place of one that did not load. */
export const NOT_LOADED = 'not-loaded';

/** Each page has a name that tells Google Analytics nothing about the log. */
export const routes: (Routes[number] & { data: CountedPage })[] = [
  {
    path: '',
    pathMatch: 'full',
    // As in index.html, which has the title until the site starts.
    title: 'ForeverLogs - WoW Forever raid log analyzer, no upload',
    data: { countedAs: 'home' },
    loadComponent: () => import('./home/home').then((module) => module.Home),
  },
  {
    path: 'logs/:startTime',
    title: 'Raid log - ForeverLogs',
    data: { countedAs: 'log' },
    loadComponent: () => import('./library/log-page').then((module) => module.LogPage),
  },
  {
    path: 'logs/:startTime/:position',
    data: { countedAs: 'fight' },
    // The page sets its title. The router would replace it each time that a filter changes the address.
    loadComponent: () => import('./fight/fight-page').then((module) => module.FightPage),
  },
  {
    path: 'guide',
    title: 'Record a combat log - ForeverLogs',
    data: { countedAs: 'guide' },
    loadComponent: () => import('./guide/guide').then((module) => module.Guide),
  },
  {
    path: NOT_LOADED,
    title: 'Page not loaded - ForeverLogs',
    data: { countedAs: 'not-loaded' },
    component: NotLoaded,
  },
  {
    path: '**',
    title: 'Page not found - ForeverLogs',
    data: { countedAs: 'not-found' },
    loadComponent: () => import('./not-found/not-found').then((module) => module.NotFound),
  },
];
