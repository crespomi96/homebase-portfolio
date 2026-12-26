import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { routes } from '../../../app.routes';
import { Navbar } from './navbar';

describe('Navbar', () => {
  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');

    await TestBed.configureTestingModule({
      imports: [Navbar],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  it('toggles dark/light mode, aria-pressed, aria-label, and data-theme on #theme-toggle-btn click', () => {
    const fixture = TestBed.createComponent(Navbar);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const toggleBtn = host.querySelector('#theme-toggle-btn') as HTMLButtonElement;
    expect(toggleBtn).not.toBeNull();

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
    expect(toggleBtn.getAttribute('aria-label')).toBe('Switch to light mode');
    expect(toggleBtn.textContent).toContain('Light');

    toggleBtn.click();
    fixture.detectChanges();

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');
    expect(toggleBtn.getAttribute('aria-label')).toBe('Switch to dark mode');
    expect(toggleBtn.textContent).toContain('Dark');

    toggleBtn.click();
    fixture.detectChanges();

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
    expect(toggleBtn.getAttribute('aria-label')).toBe('Switch to light mode');
  });

  it('renders navigation links matching application routes and updates active state', async () => {
    const fixture = TestBed.createComponent(Navbar);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const homeLink = host.querySelector('#nav-home-link') as HTMLAnchorElement;
    const projectsLink = host.querySelector('#nav-projects-link') as HTMLAnchorElement;
    const roadmapLink = host.querySelector('#nav-roadmap-link') as HTMLAnchorElement;
    const aboutLink = host.querySelector('#nav-about-link') as HTMLAnchorElement;
    const brandLink = host.querySelector('a.brand') as HTMLAnchorElement;

    expect(brandLink.getAttribute('href')).toBe('/');
    expect(homeLink.getAttribute('href')).toBe('/');
    expect(projectsLink.getAttribute('href')).toBe('/#projects');
    expect(roadmapLink.getAttribute('href')).toBe('/roadmap');
    expect(aboutLink.getAttribute('href')).toBe('/about');

    expect(homeLink.classList.contains('is-active')).toBe(true);
    expect(roadmapLink.classList.contains('is-active')).toBe(false);

    await router.navigateByUrl('/roadmap');
    fixture.detectChanges();
    expect(roadmapLink.classList.contains('is-active')).toBe(true);
    expect(homeLink.classList.contains('is-active')).toBe(false);

    await router.navigateByUrl('/about');
    fixture.detectChanges();
    expect(aboutLink.classList.contains('is-active')).toBe(true);
    expect(roadmapLink.classList.contains('is-active')).toBe(false);
  });
});
