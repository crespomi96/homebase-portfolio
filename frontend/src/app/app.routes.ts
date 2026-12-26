import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Homebase | Developer Portfolio',
    loadComponent: () => import('./features/home/home-page').then((m) => m.HomePage),
  },
  {
    path: 'projects',
    title: 'Projects | Homebase Portfolio',
    loadComponent: () => import('./features/projects/projects-page').then((m) => m.ProjectsPage),
  },
  {
    path: 'roadmap',
    title: 'Roadmap | Homebase Portfolio',
    loadComponent: () => import('./features/roadmap/roadmap-page').then((m) => m.RoadmapPage),
  },
  {
    path: 'tickets',
    title: 'IT Service Desk | Homebase Portfolio',
    loadComponent: () => import('./features/tickets/tickets-page').then((m) => m.TicketsPage),
  },
  {
    path: 'about',
    title: 'About Me | Homebase Portfolio',
    loadComponent: () => import('./features/about/about-page').then((m) => m.AboutPage),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
