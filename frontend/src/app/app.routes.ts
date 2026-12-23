import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Homebase — Developer Portfolio',
    loadComponent: () => import('./features/home/home-page').then((m) => m.HomePage),
  },
  {
    path: 'about',
    title: 'About Me — Homebase Portfolio',
    loadComponent: () => import('./features/about/about-page').then((m) => m.AboutPage),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
