import { type Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'ForeverLogs',
    loadComponent: () => import('./home/home').then((module) => module.Home),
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
