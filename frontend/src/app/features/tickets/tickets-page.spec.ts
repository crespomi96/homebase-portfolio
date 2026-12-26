import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PRIMARY_OWNER_EMAIL } from '../../core/config/firebase.config';
import { AuthUserSummary, UserProfile } from '../../core/models/auth.models';
import { Submission, Ticket } from '../../core/models/ticket.models';
import { AuthService } from '../../core/services/auth.service';
import { TicketRoutingService } from '../../core/services/ticket-routing.service';
import { TicketService } from '../../core/services/ticket.service';
import { TicketsPage } from './tickets-page';

const SEED_TICKETS: Ticket[] = [
  {
    id: 'INC-001',
    title: 'Replace stiff About page heading',
    description: 'Update heading copy on the About page.',
    category: 'copy',
    affected_area: 'about',
    priority: 'P4',
    status: 'resolved',
    assigned_role: 'homebase-marketer',
    handoff_roles: ['homebase-dev'],
    work_notes: [
      {
        id: 'n1',
        author: 'Marketer',
        author_role: 'homebase-marketer',
        body: 'Proposed Tech Stack & Practices.',
        created_at: '2026-12-25T10:00:00Z',
      },
    ],
    resolution_summary: 'Updated heading.',
    created_at: '2026-12-25T09:00:00Z',
    updated_at: '2026-12-25T11:00:00Z',
    source_submission_id: null,
  },
  {
    id: 'INC-002',
    title: 'Update LinkedIn URL slug',
    description: 'Waiting on custom vanity URL handle from owner.',
    category: 'copy',
    affected_area: 'profile',
    priority: 'P3',
    status: 'waiting_on_owner',
    assigned_role: 'homebase-marketer',
    handoff_roles: ['homebase-pm'],
    work_notes: [],
    resolution_summary: '',
    created_at: '2026-12-25T09:30:00Z',
    updated_at: '2026-12-25T12:00:00Z',
    source_submission_id: null,
  },
];

const MOCK_SUBMISSIONS: Submission[] = [
  {
    id: 'sub-1',
    title: 'Fix button alignment on mobile',
    description: 'The navbar button sits slightly tight on narrow screens.',
    category: 'ux',
    affected_area: 'navigation',
    priority: 'P3',
    suggested_role: 'homebase-dev',
    status: 'pending',
    submittedByUid: 'viewer-1',
    submittedByEmail: 'viewer@example.com',
    submittedByName: 'Alex Viewer',
    created_at: '2026-12-25T15:00:00Z',
    updated_at: '2026-12-25T15:00:00Z',
    promoted_ticket_id: null,
    reviewer_note: null,
  },
];

const MOCK_USERS: UserProfile[] = [
  {
    uid: 'owner-uid',
    displayName: 'Michael Crespo',
    email: PRIMARY_OWNER_EMAIL,
    photoURL: null,
    role: 'admin',
    createdAt: '2026-12-20T00:00:00Z',
    lastLoginAt: '2026-12-25T15:00:00Z',
  },
  {
    uid: 'viewer-1',
    displayName: 'Alex Viewer',
    email: 'viewer@example.com',
    photoURL: null,
    role: 'viewer',
    createdAt: '2026-12-22T00:00:00Z',
    lastLoginAt: '2026-12-25T15:00:00Z',
  },
];

function makeAuthStub(user: AuthUserSummary | null, isAdmin: boolean) {
  return {
    user: signal(user),
    isAdmin: signal(isAdmin),
    isOwner: signal(user?.email === PRIMARY_OWNER_EMAIL),
    role: signal<'admin' | 'viewer'>(isAdmin ? 'admin' : 'viewer'),
    firebaseConfigured: signal(true),
    authReady: signal(true),
    authError: signal<string | null>(null),
    signingIn: signal(false),
    signInWithGoogle: vi.fn(async () => undefined),
  };
}

function makeTicketServiceStub(overrides?: {
  tickets?: Ticket[];
  submissions?: Submission[];
  users?: UserProfile[];
  dataSource?: 'firestore' | 'static-snapshot';
  firestoreEmpty?: boolean;
  errorMessage?: string | null;
}) {
  return {
    tickets: signal(overrides?.tickets ?? SEED_TICKETS),
    submissions: signal(overrides?.submissions ?? []),
    users: signal(overrides?.users ?? []),
    dataSource: signal<'firestore' | 'static-snapshot'>(overrides?.dataSource ?? 'firestore'),
    firestoreEmpty: signal(overrides?.firestoreEmpty ?? false),
    loading: signal(false),
    errorMessage: signal<string | null>(overrides?.errorMessage ?? null),
    busy: signal(false),
    connect: vi.fn(async () => undefined),
    createTicket: vi.fn(async () => SEED_TICKETS[0]),
    createSubmission: vi.fn(async () => MOCK_SUBMISSIONS[0]),
    updateTicket: vi.fn(async () => undefined),
    addWorkNote: vi.fn(async () => undefined),
    promoteSubmission: vi.fn(async () => SEED_TICKETS[0]),
    dismissSubmission: vi.fn(async () => undefined),
    seedFromSnapshot: vi.fn(async () => SEED_TICKETS.length),
    toggleUserRole: vi.fn(async () => undefined),
  };
}

describe('TicketRoutingService', () => {
  const routing = new TicketRoutingService();

  it('routes explicit categories, security overrides, keyword winners, and area fallbacks deterministically', () => {
    const copy = routing.route('copy', 'about', 'Small update', 'Change paragraph.');
    expect(copy.assigned_role).toBe('homebase-marketer');
    expect(copy.reason).toContain("category is 'copy'");
    expect(copy.handoff_roles).toContain('homebase-dev');

    const secOverride = routing.route(
      'bug',
      'tickets',
      'Potential XSS issue',
      'Form allows unsafe innerHTML injection.',
    );
    expect(secOverride.assigned_role).toBe('homebase-security');
    expect(secOverride.reason).toContain('security keyword override');
    expect(secOverride.handoff_roles).toContain('homebase-dev');

    const devScore = routing.route(
      'ux',
      'navigation',
      'Slow route transition',
      'Angular cache and CSS animation need tuning on mobile.',
    );
    expect(devScore.assigned_role).toBe('homebase-dev');
    expect(devScore.matched_keywords.length).toBeGreaterThanOrEqual(3);

    const fallback = routing.route('feature', 'infrastructure', 'General idea', 'Something neat.');
    expect(fallback.assigned_role).toBe('homebase-ops');
    expect(fallback.reason).toContain("default owner for affected area 'infrastructure'");
  });

  it('builds a complete Antigravity dispatch prompt', () => {
    const prompt = routing.buildDispatchPrompt(SEED_TICKETS[0]);
    expect(prompt).toContain('`homebase-marketer`');
    expect(prompt).toContain('INC-001');
    expect(prompt).toContain('Proposed Tech Stack & Practices.');
    expect(prompt).not.toContain('—');
  });
});

describe('TicketsPage', () => {
  it('gates Admin tabs and moderation actions away from Viewers', async () => {
    const authStub = makeAuthStub(
      {
        uid: 'viewer-1',
        email: 'viewer@example.com',
        emailVerified: true,
        displayName: 'Alex Viewer',
        photoURL: null,
      },
      false,
    );
    const serviceStub = makeTicketServiceStub({
      submissions: MOCK_SUBMISSIONS,
      users: MOCK_USERS,
    });

    await TestBed.configureTestingModule({
      imports: [TicketsPage],
      providers: [
        { provide: AuthService, useValue: authStub },
        { provide: TicketService, useValue: serviceStub },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TicketsPage);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#tab-users-btn')).toBeNull();
    expect(host.querySelector('#open-intake-btn')?.textContent).toContain('+ Submit Request');
    expect(host.querySelector('#stat-waiting')?.textContent?.trim()).toBe('1');
    expect(host.querySelector('#stat-resolved')?.textContent?.trim()).toBe('1');

    (host.querySelector('#tab-submissions-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.textContent).toContain('Fix button alignment on mobile');
    expect(host.textContent).not.toContain('Promote to Official Ticket');
    expect(host.textContent).not.toContain('viewer@example.com');
  });

  it('shows Admin moderation, Users & Roles tab, and protects primary owner from demotion', async () => {
    const authStub = makeAuthStub(
      {
        uid: 'owner-uid',
        email: PRIMARY_OWNER_EMAIL,
        emailVerified: true,
        displayName: 'Michael Crespo',
        photoURL: null,
      },
      true,
    );
    const serviceStub = makeTicketServiceStub({
      submissions: MOCK_SUBMISSIONS,
      users: MOCK_USERS,
    });

    await TestBed.configureTestingModule({
      imports: [TicketsPage],
      providers: [
        { provide: AuthService, useValue: authStub },
        { provide: TicketService, useValue: serviceStub },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TicketsPage);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#tab-users-btn')).not.toBeNull();
    expect(host.querySelector('#open-intake-btn')?.textContent).toContain('+ New Ticket');

    (host.querySelector('#tab-submissions-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.textContent).toContain('Promote to Official Ticket');
    expect(host.textContent).toContain('viewer@example.com');

    (host.querySelector('#tab-users-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.textContent).toContain('Primary Owner (Protected)');
    expect(host.textContent).toContain('Promote to Admin');

    const promoteRoleBtn = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Promote to Admin'),
    ) as HTMLButtonElement;
    promoteRoleBtn.click();
    await fixture.whenStable();
    expect(serviceStub.toggleUserRole).toHaveBeenCalledWith(MOCK_USERS[1]);
  });

  it('opens ticket detail drawer with dispatch prompt copy and filters queue', async () => {
    const authStub = makeAuthStub(null, false);
    const serviceStub = makeTicketServiceStub();

    await TestBed.configureTestingModule({
      imports: [TicketsPage],
      providers: [
        { provide: AuthService, useValue: authStub },
        { provide: TicketService, useValue: serviceStub },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TicketsPage);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('tr.ticket-row').length).toBe(2);

    const statusSelect = host.querySelector('#filter-status-select') as HTMLSelectElement;
    statusSelect.value = 'waiting_on_owner';
    statusSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(host.querySelectorAll('tr.ticket-row').length).toBe(1);
    expect(host.textContent).toContain('INC-002');

    (host.querySelector('tr.ticket-row') as HTMLTableRowElement).click();
    fixture.detectChanges();
    expect(host.querySelector('#detail-drawer-title')?.textContent).toContain(
      'Update LinkedIn URL slug',
    );
    expect(host.querySelector('#copy-dispatch-btn')).not.toBeNull();
  });

  it('renders mobile queue and admin user cards with working actions', async () => {
    const authStub = makeAuthStub(
      {
        uid: 'owner-uid',
        email: PRIMARY_OWNER_EMAIL,
        emailVerified: true,
        displayName: 'Michael Crespo',
        photoURL: null,
      },
      true,
    );
    const serviceStub = makeTicketServiceStub({
      users: MOCK_USERS,
    });

    await TestBed.configureTestingModule({
      imports: [TicketsPage],
      providers: [
        { provide: AuthService, useValue: authStub },
        { provide: TicketService, useValue: serviceStub },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TicketsPage);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('.mobile-ticket-card').length).toBe(2);

    const statusSelect = host.querySelector('#filter-status-select') as HTMLSelectElement;
    statusSelect.value = 'waiting_on_owner';
    statusSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const filteredCards = host.querySelectorAll('.mobile-ticket-card');
    expect(filteredCards.length).toBe(1);
    (filteredCards[0] as HTMLElement).click();
    fixture.detectChanges();
    expect(host.querySelector('#detail-drawer-title')?.textContent).toContain(
      'Update LinkedIn URL slug',
    );

    (host.querySelector('#tab-users-btn') as HTMLButtonElement).click();
    fixture.detectChanges();

    const userCards = host.querySelectorAll('.mobile-user-card');
    expect(userCards.length).toBe(MOCK_USERS.length);
    expect(userCards[0].textContent).toContain('Primary Owner (Protected)');

    const promoteBtn = Array.from(userCards[1].querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Promote to Admin'),
    ) as HTMLButtonElement;
    promoteBtn.click();
    await fixture.whenStable();
    expect(serviceStub.toggleUserRole).toHaveBeenCalledWith(MOCK_USERS[1]);
  });
});
