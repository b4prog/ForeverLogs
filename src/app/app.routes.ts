import { type Routes } from '@angular/router';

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
    title: 'Try - ForeverLogs',
    loadComponent: () => import('./fight/fight-page').then((module) => module.FightPage),
  },
  {
    path: 'guide',
    title: 'Record a combat log - ForeverLogs',
    loadComponent: () => import('./guide/guide').then((module) => module.Guide),
  },
  {
    path: '**',
    title: 'Page not found - ForeverLogs',
    loadComponent: () => import('./not-found/not-found').then((module) => module.NotFound),
  },
];
