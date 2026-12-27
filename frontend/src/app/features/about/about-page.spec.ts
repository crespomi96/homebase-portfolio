import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Profile } from '../../core/models/portfolio.models';
import { PortfolioApiService } from '../../core/services/portfolio-api.service';
import { AboutPage } from './about-page';

const MOCK_PROFILE: Profile = {
  name: 'Michael Crespo',
  headline: 'Software developer building practical tools and full-stack web apps.',
  location: 'Raleigh, NC',
  availability: 'Open to opportunities',
  hero_summary: 'Welcome to my homebase portfolio.',
  about_paragraphs: [
    'I build practical tools for everyday workflows.',
    'This portfolio pairs an Angular frontend with a Python FastAPI backend.',
  ],
  learning_focus: [
    { title: 'Modern Angular', description: 'Signals, reactive state, and component design.' },
    { title: 'FastAPI Services', description: 'Pydantic validation and repository protocols.' },
  ],
  skill_groups: [
    { title: 'Frontend', items: ['Angular', 'TypeScript', 'CSS'] },
    { title: 'Backend', items: ['Python', 'FastAPI'] },
  ],
  team_agents: [
    { id: 'homebase-dev', title: 'Developer', description: 'Builds and verifies features.' },
  ],
  social_links: [
    { label: 'GitHub', url: 'https://github.com/crespomi96', handle: '@crespomi96' },
    { label: 'Email', url: 'mailto:michael@example.com', handle: 'michael@example.com' },
  ],
};

describe('AboutPage', () => {
  it('renders profile bio, focus cards, skill pills, and social links', async () => {
    const apiStub = {
      getProfile: () => of(MOCK_PROFILE),
    };

    await TestBed.configureTestingModule({
      imports: [AboutPage],
      providers: [provideRouter([]), { provide: PortfolioApiService, useValue: apiStub }],
    }).compileComponents();

    const fixture = TestBed.createComponent(AboutPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#about-heading')?.textContent).toContain("Hi, I'm Michael Crespo.");
    expect(host.querySelector('#skills-heading')?.textContent?.trim()).toBe(
      'Tech Stack & Practices',
    );
    expect(host.querySelector('.facts-cta')?.getAttribute('href')).toBe('/projects');
    expect(host.textContent).toContain('Angular + Firebase (Live)');
    expect(host.textContent).toContain(MOCK_PROFILE.headline);
    expect(host.textContent).toContain(MOCK_PROFILE.about_paragraphs[0]);

    const focusCards = host.querySelectorAll('[aria-labelledby="focus-heading"] .focus-card');
    expect(focusCards.length).toBe(2);
    expect(focusCards[0].textContent).toContain('01');
    expect(focusCards[0].textContent).toContain('Modern Angular');
    expect(focusCards[1].textContent).toContain('02');

    const team = host.querySelector('[aria-labelledby="team-heading"]');
    expect(team?.textContent).toContain('Meet the Team!');
    expect(team?.querySelector('h3')?.textContent).toBe('Developer');
    expect(team?.querySelector('a')?.getAttribute('href')).toBe('/tickets');

    const skillPills = Array.from(host.querySelectorAll('.tech-pill')).map((el) =>
      el.textContent?.trim(),
    );
    expect(skillPills).toEqual(['Angular', 'TypeScript', 'CSS', 'Python', 'FastAPI']);

    const socialLinks = host.querySelectorAll<HTMLAnchorElement>('.social-card');
    expect(socialLinks.length).toBe(2);
    expect(socialLinks[0].getAttribute('href')).toBe('https://github.com/crespomi96');
    expect(socialLinks[0].getAttribute('target')).toBe('_blank');
    expect(socialLinks[1].getAttribute('target')).toBe('_self');
  });

  it('shows error banner on API failure and recovers on retry', async () => {
    let attempts = 0;
    const apiStub = {
      getProfile: () => {
        attempts += 1;
        return attempts === 1 ? throwError(() => new Error('Network error')) : of(MOCK_PROFILE);
      },
    };

    await TestBed.configureTestingModule({
      imports: [AboutPage],
      providers: [provideRouter([]), { provide: PortfolioApiService, useValue: apiStub }],
    }).compileComponents();

    const fixture = TestBed.createComponent(AboutPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const errorBanner = host.querySelector('.error-banner');
    expect(errorBanner).not.toBeNull();
    expect(errorBanner?.textContent).toContain('Profile unavailable');
    expect(errorBanner?.textContent).toContain(
      "Couldn't load profile details right now. Please try again in a moment.",
    );

    const retryBtn = errorBanner?.querySelector('button') as HTMLButtonElement;
    retryBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector('.error-banner')).toBeNull();
    expect(host.querySelector('#about-heading')?.textContent).toContain("Hi, I'm Michael Crespo.");
  });
});
