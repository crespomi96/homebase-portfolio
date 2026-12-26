import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ProjectListResponse } from '../../core/models/portfolio.models';
import { PortfolioApiService } from '../../core/services/portfolio-api.service';
import { ProjectsPage } from './projects-page';

const MOCK_PROJECTS: ProjectListResponse = {
  total: 3,
  available_statuses: ['live', 'in_progress', 'planned'],
  items: [
    {
      slug: 'ticketing-system',
      name: 'Homebase IT Ticketing System',
      tagline: 'Service desk and triage.',
      description: 'Internal ticketing workflow.',
      status: 'live',
      category: 'ITSM',
      tech_stack: ['Angular', 'Cloud Firestore'],
      highlights: ['Auto-routing'],
      links: [{ label: 'Open Service Desk', url: '/tickets', kind: 'live' }],
      featured: true,
      thumbnail_url: null,
    },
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
      thumbnail_url: null,
    },
    {
      slug: 'future-lab',
      name: 'Future Lab',
      tagline: 'Planned automation idea.',
      description: 'Draft concept.',
      status: 'planned',
      category: 'Experiments',
      tech_stack: ['Python'],
      highlights: ['TBD'],
      links: [],
      featured: false,
      thumbnail_url: null,
    },
  ],
};

describe('ProjectsPage', () => {
  it('renders all projects and filters by status chip', async () => {
    const apiStub = {
      getProjects: () => of(MOCK_PROJECTS),
    };

    await TestBed.configureTestingModule({
      imports: [ProjectsPage],
      providers: [provideRouter([]), { provide: PortfolioApiService, useValue: apiStub }],
    }).compileComponents();

    const fixture = TestBed.createComponent(ProjectsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('app-project-card').length).toBe(3);
    expect(host.querySelector('.filter-count')?.textContent?.trim()).toBe('3 projects');

    const liveBtn = host.querySelector('#projects-filter-live-btn') as HTMLButtonElement;
    liveBtn.click();
    fixture.detectChanges();

    expect(liveBtn.classList.contains('is-selected')).toBe(true);
    expect(host.querySelectorAll('app-project-card').length).toBe(1);
    expect(host.querySelector('.filter-count')?.textContent?.trim()).toBe('1 project');
    expect(host.textContent).toContain('Homebase IT Ticketing System');
  });

  it('shows error banner on failure and recovers on retry', async () => {
    let attempts = 0;
    const apiStub = {
      getProjects: () => {
        attempts += 1;
        return attempts === 1 ? throwError(() => new Error('Boom')) : of(MOCK_PROJECTS);
      },
    };

    await TestBed.configureTestingModule({
      imports: [ProjectsPage],
      providers: [provideRouter([]), { provide: PortfolioApiService, useValue: apiStub }],
    }).compileComponents();

    const fixture = TestBed.createComponent(ProjectsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.error-banner')).not.toBeNull();

    (host.querySelector('#projects-retry-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector('.error-banner')).toBeNull();
    expect(host.querySelectorAll('app-project-card').length).toBe(3);
  });
});
