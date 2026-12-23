import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Profile, ProjectListResponse } from '../../core/models/portfolio.models';
import { PortfolioApiService } from '../../core/services/portfolio-api.service';
import { HomePage } from './home-page';

const MOCK_PROFILE: Profile = {
  name: 'Alex Rivera',
  monogram: 'AR',
  headline: 'Full-stack builder crafting practical software.',
  location: 'United States',
  availability: 'Open to opportunities',
  hero_summary: 'Welcome to my homebase portfolio.',
  about_paragraphs: ['Building practical apps with Angular and FastAPI.'],
  learning_focus: [
    { topic: 'Angular', description: 'Signals and standalone architecture.' },
  ],
  skill_groups: [{ title: 'Frontend', items: ['Angular 22', 'TypeScript'] }],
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
      links: [{ label: 'Live App', url: 'https://job-tracker.example.com', kind: 'live' }],
      featured: true,
      thumbnail_url: '/images/job-tracker-card.jpg',
      updated_label: 'Active Build',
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
      links: [{ label: 'Live App', url: 'https://gig-tracker.example.com', kind: 'live' }],
      featured: true,
      thumbnail_url: '/images/gig-tracker-card.jpg',
      updated_label: 'Launched',
    },
  ],
};

describe('HomePage', () => {
  beforeEach(async () => {
    const apiStub = {
      getProfile: () => of(MOCK_PROFILE),
      getProjects: () => of(MOCK_PROJECTS),
    };

    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [
        provideRouter([]),
        { provide: PortfolioApiService, useValue: apiStub },
      ],
    }).compileComponents();
  });

  it('renders both projects from the API and filters by status', async () => {
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('app-project-card').length).toBe(2);
    expect(host.textContent).toContain('Job Application Tracker');
    expect(host.textContent).toContain('Gig Tracker');

    const liveFilterBtn = host.querySelector('#filter-live-btn') as HTMLButtonElement;
    liveFilterBtn.click();
    fixture.detectChanges();

    const cardsAfterFilter = host.querySelectorAll('app-project-card');
    expect(cardsAfterFilter.length).toBe(1);
    expect(cardsAfterFilter[0].textContent).toContain('Gig Tracker');
  });
});
