import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Profile, ProjectListResponse } from '../../core/models/portfolio.models';
import { PortfolioApiService } from '../../core/services/portfolio-api.service';
import { HomePage } from './home-page';

const MOCK_PROFILE: Profile = {
  name: 'Michael Crespo',
  headline: 'Software developer building practical tools and full-stack web apps.',
  location: 'Raleigh, NC',
  availability: 'Open to opportunities',
  hero_summary: 'Welcome to my homebase portfolio.',
  about_paragraphs: ['Building practical apps with Angular and Firebase.'],
  learning_focus: [
    { title: 'Full-Stack Web Engineering', description: 'Angular and FastAPI architecture.' },
    {
      title: 'ServiceNow-Style Ticketing Systems',
      description: 'IT workflow and status tracking.',
    },
    { title: 'Project Management', description: 'Scoped iterations and delegation.' },
    { title: 'Cloud & Deployment Readiness', description: 'Cloud Run and Firestore.' },
  ],
  skill_groups: [{ title: 'Frontend', items: ['Angular', 'TypeScript'] }],
  social_links: [{ label: 'GitHub', url: 'https://github.com/example', handle: '@example' }],
};

const MOCK_PROJECTS: ProjectListResponse = {
  total: 3,
  available_statuses: ['live', 'in_progress', 'planned'],
  items: [
    {
      slug: 'job-application-tracker',
      name: 'Job Application Tracker',
      tagline: 'Structured job search pipeline.',
      description: 'Track roles and interviews.',
      status: 'in_progress',
      category: 'Career',
      tech_stack: ['Angular', 'Firebase'],
      highlights: ['Stage pipeline'],
      links: [{ label: 'Open Live Tracker', url: 'https://job-tracker.example.com', kind: 'live' }],
      featured: true,
      thumbnail_url: '/images/job-tracker-card.jpg',
    },
    {
      slug: 'gig-tracker',
      name: 'Gig Tracker',
      tagline: 'Earnings and mileage tracker.',
      description: 'Track gig shifts and payouts.',
      status: 'live',
      category: 'Finance',
      tech_stack: ['Firebase', 'TypeScript'],
      highlights: ['Shift ledger'],
      links: [{ label: 'Open Live Tracker', url: 'https://gig-tracker.example.com', kind: 'live' }],
      featured: true,
      thumbnail_url: '/images/gig-tracker-card.jpg',
    },
    {
      slug: 'experimental-cli',
      name: 'Experimental CLI',
      tagline: 'Internal helper utility.',
      description: 'Not featured on the landing page.',
      status: 'planned',
      category: 'Tooling',
      tech_stack: ['Python'],
      highlights: ['Dry-run mode'],
      links: [],
      featured: false,
      thumbnail_url: null,
    },
  ],
};

describe('HomePage', () => {
  it('renders only featured projects, links to /projects, and caps learning focus preview to 3', async () => {
    const apiStub = {
      getProfile: () => of(MOCK_PROFILE),
      getProjects: () => of(MOCK_PROJECTS),
    };

    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideRouter([]), { provide: PortfolioApiService, useValue: apiStub }],
    }).compileComponents();

    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('app-project-card').length).toBe(2);
    expect(host.textContent).toContain('Job Application Tracker');
    expect(host.textContent).toContain('Gig Tracker');
    expect(host.textContent).not.toContain('Experimental CLI');

    const exploreBtn = host.querySelector('#hero-explore-projects-btn') as HTMLAnchorElement;
    const viewAllLink = host.querySelector('#home-view-all-projects-link') as HTMLAnchorElement;
    expect(exploreBtn.getAttribute('href')).toBe('/projects');
    expect(viewAllLink.getAttribute('href')).toBe('/projects');

    const focusPreviewItems = host.querySelectorAll('.focus-preview-item');
    expect(focusPreviewItems.length).toBe(3);
    expect(host.textContent).toContain('Full-Stack Web Engineering');
    expect(host.textContent).toContain('Project Management');
    expect(host.textContent).not.toContain('Cloud & Deployment Readiness');
  });

  it('shows error banner on API failure and recovers when #retry-load-btn is clicked', async () => {
    let attempts = 0;
    const apiStub = {
      getProfile: () => {
        attempts += 1;
        return attempts === 1 ? throwError(() => new Error('Network error')) : of(MOCK_PROFILE);
      },
      getProjects: () =>
        attempts === 1 ? throwError(() => new Error('Network error')) : of(MOCK_PROJECTS),
    };

    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [provideRouter([]), { provide: PortfolioApiService, useValue: apiStub }],
    }).compileComponents();

    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const errorBanner = host.querySelector('.error-banner');
    expect(errorBanner).not.toBeNull();
    expect(errorBanner?.textContent).toContain('Backend connection unavailable');

    const retryBtn = host.querySelector('#retry-load-btn') as HTMLButtonElement;
    expect(retryBtn).not.toBeNull();
    retryBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector('.error-banner')).toBeNull();
    expect(host.querySelectorAll('app-project-card').length).toBe(2);
    expect(host.textContent).toContain('Gig Tracker');
  });
});
