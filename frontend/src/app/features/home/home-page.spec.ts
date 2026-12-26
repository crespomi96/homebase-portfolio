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
  about_paragraphs: ['Building practical apps with Angular and FastAPI.'],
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
  total: 2,
  available_statuses: ['live', 'in_progress'],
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
  ],
};

describe('HomePage', () => {
  it('renders both projects from the API, caps learning focus preview to 3, and filters by status', async () => {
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

    const focusPreviewItems = host.querySelectorAll('.focus-preview-item');
    expect(focusPreviewItems.length).toBe(3);
    expect(host.textContent).toContain('Full-Stack Web Engineering');
    expect(host.textContent).toContain('Project Management');
    expect(host.textContent).not.toContain('Cloud & Deployment Readiness');

    const liveFilterBtn = host.querySelector('#filter-live-btn') as HTMLButtonElement;
    liveFilterBtn.click();
    fixture.detectChanges();

    const cardsAfterFilter = host.querySelectorAll('app-project-card');
    expect(cardsAfterFilter.length).toBe(1);
    expect(cardsAfterFilter[0].textContent).toContain('Gig Tracker');
  });

  it('updates .is-selected, count label, and rendered cards across filter chips', async () => {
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
    const allBtn = host.querySelector('#filter-all-btn') as HTMLButtonElement;
    const liveBtn = host.querySelector('#filter-live-btn') as HTMLButtonElement;
    const inProgressBtn = host.querySelector('#filter-in_progress-btn') as HTMLButtonElement;
    const countLabel = host.querySelector('.filter-count') as HTMLElement;

    expect(allBtn.classList.contains('is-selected')).toBe(true);
    expect(liveBtn.classList.contains('is-selected')).toBe(false);
    expect(inProgressBtn.classList.contains('is-selected')).toBe(false);
    expect(countLabel.textContent?.trim()).toBe('2 projects');
    expect(host.querySelectorAll('app-project-card').length).toBe(2);

    liveBtn.click();
    fixture.detectChanges();

    expect(allBtn.classList.contains('is-selected')).toBe(false);
    expect(liveBtn.classList.contains('is-selected')).toBe(true);
    expect(inProgressBtn.classList.contains('is-selected')).toBe(false);
    expect(countLabel.textContent?.trim()).toBe('1 project');
    expect(host.querySelectorAll('app-project-card').length).toBe(1);
    expect(host.querySelector('app-project-card')?.textContent).toContain('Gig Tracker');

    inProgressBtn.click();
    fixture.detectChanges();

    expect(liveBtn.classList.contains('is-selected')).toBe(false);
    expect(inProgressBtn.classList.contains('is-selected')).toBe(true);
    expect(countLabel.textContent?.trim()).toBe('1 project');
    expect(host.querySelectorAll('app-project-card').length).toBe(1);
    expect(host.querySelector('app-project-card')?.textContent).toContain(
      'Job Application Tracker',
    );

    allBtn.click();
    fixture.detectChanges();

    expect(allBtn.classList.contains('is-selected')).toBe(true);
    expect(inProgressBtn.classList.contains('is-selected')).toBe(false);
    expect(countLabel.textContent?.trim()).toBe('2 projects');
    expect(host.querySelectorAll('app-project-card').length).toBe(2);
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
