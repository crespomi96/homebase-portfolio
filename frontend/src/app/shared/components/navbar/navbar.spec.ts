import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { routes } from '../../../app.routes';
import { AuthUserSummary } from '../../../core/models/auth.models';
import { AuthService } from '../../../core/services/auth.service';
import { Navbar } from './navbar';

function createAuthStub(options?: {
  user?: AuthUserSummary | null;
  isAdmin?: boolean;
  configured?: boolean;
}) {
  const user = signal<AuthUserSummary | null>(options?.user ?? null);
  const isAdmin = signal(options?.isAdmin ?? false);
  const firebaseConfigured = signal(options?.configured ?? true);
  const signingIn = signal(false);
  const authError = signal<string | null>(null);

  return {
    user,
    isAdmin,
    isOwner: signal(false),
    role: signal<'admin' | 'viewer'>(options?.isAdmin ? 'admin' : 'viewer'),
    firebaseConfigured,
    signingIn,
    authError,
    authReady: signal(true),
    signInWithGoogle: vi.fn(async () => undefined),
    signOut: vi.fn(async () => {
      user.set(null);
    }),
    clearError: vi.fn(() => authError.set(null)),
  };
}

describe('Navbar', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('toggles dark/light mode, aria-pressed, aria-label, and data-theme on #theme-toggle-btn click', async () => {
    await TestBed.configureTestingModule({
      imports: [Navbar],
      providers: [provideRouter(routes), { provide: AuthService, useValue: createAuthStub() }],
    }).compileComponents();

    const fixture = TestBed.createComponent(Navbar);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const toggleBtn = host.querySelector('#theme-toggle-btn') as HTMLButtonElement;
    expect(toggleBtn).not.toBeNull();

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
    expect(toggleBtn.getAttribute('aria-label')).toBe('Switch to light mode');

    toggleBtn.click();
    fixture.detectChanges();

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false');
    expect(toggleBtn.getAttribute('aria-label')).toBe('Switch to dark mode');
  });

  it('keeps exactly 4 nav links pointing to /, /projects, /roadmap, and /about with active states', async () => {
    await TestBed.configureTestingModule({
      imports: [Navbar],
      providers: [provideRouter(routes), { provide: AuthService, useValue: createAuthStub() }],
    }).compileComponents();

    const fixture = TestBed.createComponent(Navbar);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const navLinks = host.querySelectorAll('nav .nav-link');
    expect(navLinks.length).toBe(4);

    const homeLink = host.querySelector('#nav-home-link') as HTMLAnchorElement;
    const projectsLink = host.querySelector('#nav-projects-link') as HTMLAnchorElement;
    const roadmapLink = host.querySelector('#nav-roadmap-link') as HTMLAnchorElement;
    const aboutLink = host.querySelector('#nav-about-link') as HTMLAnchorElement;

    expect(homeLink.getAttribute('href')).toBe('/');
    expect(projectsLink.getAttribute('href')).toBe('/projects');
    expect(roadmapLink.getAttribute('href')).toBe('/roadmap');
    expect(aboutLink.getAttribute('href')).toBe('/about');
    expect(homeLink.classList.contains('is-active')).toBe(true);

    await router.navigateByUrl('/projects');
    fixture.detectChanges();
    expect(projectsLink.classList.contains('is-active')).toBe(true);
    expect(homeLink.classList.contains('is-active')).toBe(false);

    await router.navigateByUrl('/roadmap');
    fixture.detectChanges();
    expect(roadmapLink.classList.contains('is-active')).toBe(true);

    await router.navigateByUrl('/about');
    fixture.detectChanges();
    expect(aboutLink.classList.contains('is-active')).toBe(true);
  });

  it('renders Sign in when signed out and avatar role popover when signed in', async () => {
    const authStub = createAuthStub({
      user: {
        uid: 'u1',
        email: 'admin@example.com',
        emailVerified: true,
        displayName: 'Michael',
        photoURL: null,
      },
      isAdmin: true,
    });

    await TestBed.configureTestingModule({
      imports: [Navbar],
      providers: [provideRouter(routes), { provide: AuthService, useValue: authStub }],
    }).compileComponents();

    const fixture = TestBed.createComponent(Navbar);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const profileBtn = host.querySelector('#nav-profile-btn') as HTMLButtonElement;
    expect(profileBtn).not.toBeNull();
    expect(profileBtn.textContent).toContain('Admin');

    profileBtn.click();
    fixture.detectChanges();
    expect(host.querySelector('#nav-popover-tickets-link')?.getAttribute('href')).toBe('/tickets');
    expect(host.textContent).toContain('admin@example.com');

    (host.querySelector('#nav-signout-btn') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(authStub.signOut).toHaveBeenCalledTimes(1);
    expect(host.querySelector('#nav-signin-btn')).not.toBeNull();
  });
});
