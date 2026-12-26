import { type Routes } from '@angular/router';
import { NotLoaded } from './not-loaded/not-loaded';

/** The path of the page that takes the place of one that did not load. */
export const NOT_LOADED = 'not-loaded';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'ForeverLogs',
    loadComponent: () => import('./home/home').then((module) => module.Home),
  },
  {
    path: 'logs/:startTime',
    title: 'Raid log - ForeverLogs',
    loadComponent: () => import('./library/log-page').then((module) => module.LogPage),
  },
  {
    path: 'logs/:startTime/:position',
    // The page sets its title. The router would replace it each time that a filter changes the address.
    loadComponent: () => import('./fight/fight-page').then((module) => module.FightPage),
  },
  {
    path: 'guide',
    title: 'Record a combat log - ForeverLogs',
    loadComponent: () => import('./guide/guide').then((module) => module.Guide),
  },
  {
    path: NOT_LOADED,
    title: 'Page not loaded - ForeverLogs',
    component: NotLoaded,
  },
  {
    path: '**',
    title: 'Page not found - ForeverLogs',
    loadComponent: () => import('./not-found/not-found').then((module) => module.NotFound),
  },
];
