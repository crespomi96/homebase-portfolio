import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Project } from '../../../core/models/portfolio.models';
import { ProjectCard } from './project-card';

const BASE_PROJECT: Project = {
  slug: 'sample-project',
  name: 'Sample Project',
  tagline: 'Short tagline.',
  description: 'Helpful summary.',
  status: 'live',
  category: 'Demo',
  tech_stack: ['Angular'],
  highlights: ['Clean routing'],
  links: [],
  featured: true,
  thumbnail_url: null,
};

describe('ProjectCard', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectCard],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('uses routerLink (same tab, arrow) for internal app paths and href (_blank) for external URLs', () => {
    const fixture = TestBed.createComponent(ProjectCard);
    fixture.componentRef.setInput('project', {
      ...BASE_PROJECT,
      links: [
        { label: 'Open Service Desk', url: '/tickets', kind: 'live' },
        { label: 'View Repo', url: 'https://github.com/example/repo', kind: 'source' },
      ],
    });
    fixture.detectChanges();

    const links = Array.from(
      fixture.nativeElement.querySelectorAll('a.card-btn'),
    ) as HTMLAnchorElement[];
    expect(links.length).toBe(2);

    expect(links[0].getAttribute('href')).toBe('/tickets');
    expect(links[0].getAttribute('target')).toBeNull();
    expect(links[0].textContent).toContain('→');

    expect(links[1].getAttribute('href')).toBe('https://github.com/example/repo');
    expect(links[1].getAttribute('target')).toBe('_blank');
    expect(links[1].getAttribute('rel')).toBe('noopener noreferrer');
    expect(links[1].textContent).toContain('↗');
  });

  it('blocks unsafe javascript:, data:, vbscript:, and protocol-relative // URLs', () => {
    const fixture = TestBed.createComponent(ProjectCard);
    fixture.componentRef.setInput('project', {
      ...BASE_PROJECT,
      links: [
        { label: 'Bad JS', url: 'javascript:alert(1)', kind: 'live' },
        { label: 'Bad Data', url: 'data:text/html,<script>alert(1)</script>', kind: 'docs' },
        { label: 'Bad VBS', url: 'vbscript:msgbox(1)', kind: 'docs' },
        { label: 'Protocol Relative', url: '//evil.example.com/phish', kind: 'live' },
      ],
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('a.card-btn').length).toBe(0);
  });
});
