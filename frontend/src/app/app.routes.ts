import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Homebase — Developer Portfolio',
    loadComponent: () => import('./features/home/home-page').then((m) => m.HomePage),
  },
  {
    path: 'roadmap',
    title: 'Roadmap — Homebase Portfolio',
    loadComponent: () => import('./features/roadmap/roadmap-page').then((m) => m.RoadmapPage),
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
