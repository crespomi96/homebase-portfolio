import { HttpClient } from '@angular/common/http';
import { Injectable, effect, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PRIMARY_OWNER_EMAIL } from '../config/firebase.config';
import { UserProfile, UserRole } from '../models/auth.models';
import {
  HomebaseRole,
  NewIntakeDraft,
  Submission,
  SubmissionStatus,
  Ticket,
  TICKET_LIMITS,
  TicketSnapshotResponse,
  TicketStatus,
  WorkNote,
  WorkNoteAuthorRole,
} from '../models/ticket.models';
import { AuthService } from './auth.service';
import { TicketRoutingService } from './ticket-routing.service';

export type TicketDataSource = 'firestore' | 'static-snapshot';

@Injectable({ providedIn: 'root' })
export class TicketService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly routing = inject(TicketRoutingService);

  private unsubTickets: (() => void) | null = null;
  private unsubSubmissions: (() => void) | null = null;
  private unsubUsers: (() => void) | null = null;
  private started = false;
  private firestoreActive = false;

  readonly tickets = signal<Ticket[]>([]);
  readonly submissions = signal<Submission[]>([]);
  readonly users = signal<UserProfile[]>([]);
  readonly dataSource = signal<TicketDataSource>('static-snapshot');
  readonly firestoreEmpty = signal(false);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly busy = signal(false);

  constructor() {
    // Re-scope private submissions & admin users listeners whenever auth identity or role changes.
    effect(() => {
      const user = this.auth.user();
      const isAdmin = this.auth.isAdmin();
      const ready = this.auth.authReady();
      if (!this.started || !ready) {
        return;
      }
      void this.syncScopedListeners(user?.uid ?? null, isAdmin);
    });
  }

  async connect(): Promise<void> {
    if (this.started) {
      return;
    }
    this.started = true;
    this.loading.set(true);
    this.errorMessage.set(null);

    const runtime = await this.auth.ensureRuntime();
    if (!runtime) {
      await this.loadStaticSnapshot();
      return;
    }

    try {
      const firestoreSdk = await import('firebase/firestore');
      const ticketsQuery = firestoreSdk.query(
        firestoreSdk.collection(runtime.db, 'tickets'),
        firestoreSdk.orderBy('created_at', 'desc'),
      );

      this.unsubTickets = firestoreSdk.onSnapshot(
        ticketsQuery,
        (snapshot) => {
          const rows = snapshot.docs.map((docSnap) => ({
            ...(docSnap.data() as Ticket),
            id: docSnap.id,
          }));
          const firstLiveEmission = !this.firestoreActive;
          this.firestoreActive = true;
          if (rows.length === 0) {
            this.firestoreEmpty.set(true);
            void this.loadStaticSnapshot(
              'Live Firestore queue has no tickets yet. Showing the seeded audit examples below.',
            );
          } else {
            this.firestoreEmpty.set(false);
            this.tickets.set(rows);
            this.dataSource.set('firestore');
            this.loading.set(false);
            this.errorMessage.set(null);
          }
          if (firstLiveEmission && this.auth.authReady()) {
            void this.syncScopedListeners(this.auth.user()?.uid ?? null, this.auth.isAdmin());
          }
        },
        () => {
          this.firestoreActive = false;
          // Graceful read-only fallback if Firestore rules/network fail.
          void this.loadStaticSnapshot(
            'Live Firestore queue is unavailable right now. Showing the read-only snapshot.',
          );
        },
      );

      if (this.auth.authReady()) {
        await this.syncScopedListeners(this.auth.user()?.uid ?? null, this.auth.isAdmin());
      }
    } catch {
      await this.loadStaticSnapshot(
        'Live Firestore queue is unavailable right now. Showing the read-only snapshot.',
      );
    }
  }

  async createTicket(draft: NewIntakeDraft): Promise<Ticket> {
    this.assertAdmin();
    const runtime = await this.requireRuntime();
    const firestoreSdk = await import('firebase/firestore');

    const now = new Date().toISOString();
    const title = draft.title.trim().slice(0, TICKET_LIMITS.titleMax);
    const description = draft.description.trim().slice(0, TICKET_LIMITS.descriptionMax);
    const routingResult = this.routing.route(
      draft.category,
      draft.affected_area,
      title,
      description,
    );
    const id = this.nextTicketId();

    const ticket: Ticket = {
      id,
      title,
      description,
      category: draft.category,
      affected_area: draft.affected_area,
      priority: draft.priority,
      status: 'triaged',
      assigned_role: draft.assigned_role_override ?? routingResult.assigned_role,
      handoff_roles: routingResult.handoff_roles.slice(0, 6),
      work_notes: [
        {
          id: `note-${Date.now()}`,
          author: (this.auth.user()?.displayName || 'Admin').slice(0, 80),
          author_role: this.auth.isOwner() ? 'owner' : 'homebase-pm',
          body: routingResult.reason.slice(0, TICKET_LIMITS.workNoteMax),
          created_at: now,
        },
      ],
      resolution_summary: '',
      created_at: now,
      updated_at: now,
      source_submission_id: null,
    };

    this.busy.set(true);
    try {
      await firestoreSdk.setDoc(firestoreSdk.doc(runtime.db, 'tickets', id), ticket);
      return ticket;
    } finally {
      this.busy.set(false);
    }
  }

  async createSubmission(draft: NewIntakeDraft): Promise<Submission> {
    const currentUser = this.auth.user();
    if (!currentUser) {
      throw new Error('Sign in with Google to submit a private request.');
    }
    const runtime = await this.requireRuntime();
    const firestoreSdk = await import('firebase/firestore');

    const now = new Date().toISOString();
    const title = draft.title.trim().slice(0, TICKET_LIMITS.titleMax);
    const description = draft.description.trim().slice(0, TICKET_LIMITS.descriptionMax);
    const routingResult = this.routing.route(
      draft.category,
      draft.affected_area,
      title,
      description,
    );
    const ref = firestoreSdk.doc(firestoreSdk.collection(runtime.db, 'submissions'));

    // Exact 15-key whitelist matching @pm's schema and firestore.rules viewer create constraints.
    const submission: Submission = {
      id: ref.id.slice(0, 64),
      title,
      description,
      category: draft.category,
      affected_area: draft.affected_area,
      priority: draft.priority,
      suggested_role: routingResult.assigned_role,
      status: 'pending',
      submittedByUid: currentUser.uid.slice(0, 128),
      submittedByEmail: currentUser.email.slice(0, 254),
      submittedByName: (currentUser.displayName || 'Portfolio Visitor').slice(0, 100),
      created_at: now,
      updated_at: now,
      promoted_ticket_id: null,
      reviewer_note: null,
    };

    this.busy.set(true);
    try {
      await firestoreSdk.setDoc(ref, submission);
      return submission;
    } finally {
      this.busy.set(false);
    }
  }

  async updateTicket(
    ticket: Ticket,
    patch: {
      status?: TicketStatus;
      assigned_role?: HomebaseRole;
      resolution_summary?: string;
    },
  ): Promise<void> {
    this.assertAdmin();
    const runtime = await this.requireRuntime();
    const firestoreSdk = await import('firebase/firestore');

    const updated: Partial<Ticket> = {
      status: patch.status ?? ticket.status,
      assigned_role: patch.assigned_role ?? ticket.assigned_role,
      resolution_summary: (patch.resolution_summary ?? ticket.resolution_summary).slice(
        0,
        TICKET_LIMITS.resolutionMax,
      ),
      updated_at: new Date().toISOString(),
    };

    this.busy.set(true);
    try {
      await firestoreSdk.updateDoc(firestoreSdk.doc(runtime.db, 'tickets', ticket.id), updated);
    } finally {
      this.busy.set(false);
    }
  }

  async addWorkNote(ticket: Ticket, body: string, authorRole?: WorkNoteAuthorRole): Promise<void> {
    this.assertAdmin();
    const trimmed = body.trim().slice(0, TICKET_LIMITS.workNoteMax);
    if (!trimmed) {
      return;
    }
    const runtime = await this.requireRuntime();
    const firestoreSdk = await import('firebase/firestore');
    const now = new Date().toISOString();

    const note: WorkNote = {
      id: `note-${Date.now()}`,
      author: (this.auth.user()?.displayName || 'Admin').slice(0, 80),
      author_role: authorRole ?? (this.auth.isOwner() ? 'owner' : 'homebase-dev'),
      body: trimmed,
      created_at: now,
    };

    const nextNotes = [...ticket.work_notes, note].slice(-50);
    this.busy.set(true);
    try {
      await firestoreSdk.updateDoc(firestoreSdk.doc(runtime.db, 'tickets', ticket.id), {
        work_notes: nextNotes,
        updated_at: now,
      });
    } finally {
      this.busy.set(false);
    }
  }

  async promoteSubmission(submission: Submission, reviewerNote = ''): Promise<Ticket> {
    this.assertAdmin();
    const runtime = await this.requireRuntime();
    const firestoreSdk = await import('firebase/firestore');

    const now = new Date().toISOString();
    const routingResult = this.routing.route(
      submission.category,
      submission.affected_area,
      submission.title,
      submission.description,
    );
    const id = this.nextTicketId();
    const trimmedNote = reviewerNote.trim().slice(0, TICKET_LIMITS.reviewerNoteMax);

    const ticket: Ticket = {
      id,
      title: submission.title.slice(0, TICKET_LIMITS.titleMax),
      description: submission.description.slice(0, TICKET_LIMITS.descriptionMax),
      category: submission.category,
      affected_area: submission.affected_area,
      priority: submission.priority,
      status: 'triaged',
      assigned_role: routingResult.assigned_role,
      handoff_roles: routingResult.handoff_roles.slice(0, 6),
      work_notes: [
        {
          id: `note-${Date.now()}`,
          author: (this.auth.user()?.displayName || 'Admin').slice(0, 80),
          author_role: this.auth.isOwner() ? 'owner' : 'homebase-pm',
          body: `Promoted from submission ${submission.id}. ${routingResult.reason}`.slice(
            0,
            TICKET_LIMITS.workNoteMax,
          ),
          created_at: now,
        },
      ],
      resolution_summary: '',
      created_at: now,
      updated_at: now,
      source_submission_id: submission.id,
    };

    const batch = firestoreSdk.writeBatch(runtime.db);
    batch.set(firestoreSdk.doc(runtime.db, 'tickets', id), ticket);
    batch.update(firestoreSdk.doc(runtime.db, 'submissions', submission.id), {
      status: 'promoted' as SubmissionStatus,
      promoted_ticket_id: id,
      reviewer_note: trimmedNote || null,
      updated_at: now,
    });

    this.busy.set(true);
    try {
      await batch.commit();
      return ticket;
    } finally {
      this.busy.set(false);
    }
  }

  async dismissSubmission(submission: Submission, reviewerNote = ''): Promise<void> {
    this.assertAdmin();
    const runtime = await this.requireRuntime();
    const firestoreSdk = await import('firebase/firestore');

    this.busy.set(true);
    try {
      await firestoreSdk.updateDoc(firestoreSdk.doc(runtime.db, 'submissions', submission.id), {
        status: 'dismissed' as SubmissionStatus,
        reviewer_note: reviewerNote.trim().slice(0, TICKET_LIMITS.reviewerNoteMax) || null,
        updated_at: new Date().toISOString(),
      });
    } finally {
      this.busy.set(false);
    }
  }

  async seedFromSnapshot(): Promise<number> {
    this.assertAdmin();
    const runtime = await this.requireRuntime();
    const firestoreSdk = await import('firebase/firestore');
    const response = await firstValueFrom(
      this.http.get<TicketSnapshotResponse>('/api-static/tickets.json'),
    );
    const items = response.items ?? [];
    if (items.length === 0) {
      return 0;
    }

    const batch = firestoreSdk.writeBatch(runtime.db);
    for (const item of items) {
      const payload: Ticket = {
        ...item,
        source_submission_id: item.source_submission_id ?? null,
      };
      batch.set(firestoreSdk.doc(runtime.db, 'tickets', item.id), payload);
    }

    this.busy.set(true);
    try {
      await batch.commit();
      return items.length;
    } finally {
      this.busy.set(false);
    }
  }

  async toggleUserRole(target: UserProfile): Promise<void> {
    this.assertAdmin();
    if (target.email.trim().toLowerCase() === PRIMARY_OWNER_EMAIL) {
      throw new Error('The primary owner account is protected and cannot be demoted.');
    }
    const runtime = await this.requireRuntime();
    const firestoreSdk = await import('firebase/firestore');
    const nextRole: UserRole = target.role === 'admin' ? 'viewer' : 'admin';

    this.busy.set(true);
    try {
      await firestoreSdk.updateDoc(firestoreSdk.doc(runtime.db, 'users', target.uid), {
        role: nextRole,
        lastLoginAt: new Date().toISOString(),
      });
    } finally {
      this.busy.set(false);
    }
  }

  ngOnDestroy(): void {
    this.unsubTickets?.();
    this.clearScopedListeners();
  }

  private async syncScopedListeners(uid: string | null, isAdmin: boolean): Promise<void> {
    this.clearScopedListeners();
    if (!uid || !this.firestoreActive) {
      return;
    }

    const runtime = await this.auth.ensureRuntime();
    if (!runtime) {
      return;
    }

    const firestoreSdk = await import('firebase/firestore');
    // Admins read all submissions; viewers MUST scope by submittedByUid to satisfy firestore.rules.
    const subQuery = isAdmin
      ? firestoreSdk.query(
          firestoreSdk.collection(runtime.db, 'submissions'),
          firestoreSdk.orderBy('created_at', 'desc'),
        )
      : firestoreSdk.query(
          firestoreSdk.collection(runtime.db, 'submissions'),
          firestoreSdk.where('submittedByUid', '==', uid),
        );

    this.unsubSubmissions = firestoreSdk.onSnapshot(
      subQuery,
      (snapshot) => {
        const rows = snapshot.docs
          .map((docSnap) => ({
            ...(docSnap.data() as Submission),
            id: docSnap.id,
          }))
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
        this.submissions.set(rows);
      },
      () => {
        this.submissions.set([]);
      },
    );

    if (isAdmin) {
      const usersQuery = firestoreSdk.query(firestoreSdk.collection(runtime.db, 'users'));
      this.unsubUsers = firestoreSdk.onSnapshot(
        usersQuery,
        (snapshot) => {
          const rows = snapshot.docs
            .map((docSnap) => ({
              ...(docSnap.data() as UserProfile),
              uid: docSnap.id,
            }))
            .sort((a, b) => a.email.localeCompare(b.email));
          this.users.set(rows);
        },
        () => {
          this.users.set([]);
        },
      );
    }
  }

  private clearScopedListeners(): void {
    this.unsubSubmissions?.();
    this.unsubSubmissions = null;
    this.unsubUsers?.();
    this.unsubUsers = null;
    this.submissions.set([]);
    this.users.set([]);
  }

  private async loadStaticSnapshot(warning?: string): Promise<void> {
    this.dataSource.set('static-snapshot');
    try {
      const response = await firstValueFrom(
        this.http.get<TicketSnapshotResponse>('/api-static/tickets.json'),
      );
      this.tickets.set(response.items ?? []);
      this.errorMessage.set(warning ?? null);
    } catch {
      this.tickets.set([]);
      this.errorMessage.set(
        warning ?? 'No ticket snapshot is available yet. Connect Firestore to load live tickets.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  private nextTicketId(): string {
    let maxNum = 0;
    for (const ticket of this.tickets()) {
      const match = /^INC-(\d+)$/i.exec(ticket.id);
      if (match) {
        maxNum = Math.max(maxNum, Number.parseInt(match[1], 10));
      }
    }
    return `INC-${String(maxNum + 1).padStart(3, '0')}`;
  }

  private assertAdmin(): void {
    if (!this.auth.isAdmin()) {
      throw new Error('Admin access is required for this action.');
    }
  }

  private async requireRuntime() {
    const runtime = await this.auth.ensureRuntime();
    if (!runtime) {
      throw new Error('Firestore is not configured in this environment.');
    }
    return runtime;
  }
}
